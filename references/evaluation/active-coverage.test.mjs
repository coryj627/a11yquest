// #357, #359, #361 and #363. Synthetic publication, simulated DNS and TLS. No live visitor,
// app-specific exception, prior asset inventory or provider access.
import assert from 'node:assert/strict';
import { hash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { workspace } from '../../web/workspace.mjs';
import { start, transport, simulateDocuments } from '../playwright/document-transport.mjs';
import { extract, replayExtraction, replayResult, temporary } from '../playwright/zip.mjs';
import { trialGuest } from './guest-trial.mjs';
import { scheduleAssets, verifyOrder } from './coverage-order.mjs';
import { limitedCoverage } from './limited-coverage.mjs';
import { configure, reviewCoverage } from './withheld-guest.mjs';

const external = 'https://assets.example.org/extra.js';
const declaration = '<script src="' + external + '"></script>';
const brief = 'Go to Guides using the header navigation, find Alpine Trails and open the article.';
const pages = ['/', '/article', '/alpine'];
const script = '/site.js', style = '/screen.css';
const js = [
  'const key = "reading-session";',
  'if (location.pathname === "/") {',
  '  if (sessionStorage.length || localStorage.length || document.cookie) throw Error();',
  '  sessionStorage.setItem(key, "fresh-marker");',
  '}',
  'if (sessionStorage.getItem(key) !== "fresh-marker") throw Error();',
  'document.documentElement.classList.add("enhanced");',
].join('\n');
const css = [
  'body { margin: auto; max-width: 65ch; font: 1.1rem/1.5 system-ui; }',
  'nav, footer { display: flex; gap: 2rem; padding: 1rem; }',
  'header, footer { background: #f1f3ef; }',
  'nav a, article a { display: none; }',
  '.enhanced nav a, .enhanced article a { display: inline; }',
  'a:focus-visible { outline: 3px solid currentColor; }',
].join('\n');

function publication() {
  const page = (title, content, extra = '') =>
    '<!doctype html><html><head><title>' + title + ' | Field notes</title>' + extra +
    '<link rel="stylesheet" href="/screen.css"><script defer src="/site.js"></script></head>' +
    '<body><header><nav><a href="/">Field notes</a><a href="/article">Guides</a>' +
    '<a href="/about">About</a></nav></header><main><h1>' + title + '</h1>' + content +
    '</main><footer><a href="/contact">Contact</a></footer></body></html>';
  return {
    body: page('Field notes', '<section><h2>Spring edition</h2><p>Explore the latest field guides.</p></section>', declaration),
    article: page('Guides', '<article><h2><a href="/coast">Coastal walks</a></h2><p>Estuary routes.</p></article>' +
      '<article><h2><a href="/alpine">Alpine Trails</a></h2><p>High passes and tarns.</p></article>'),
    styles: { [style]: css },
    scripts: {
      [script]: { body: js, headers: { 'content-type': 'text/javascript' } },
      '/alpine': { body: page('Alpine Trails', '<article><h2>Lake route</h2><p>Start at the trailhead.</p></article>') },
    },
  };
}

const files = [style, script, '/layout.css', '/sections.js', '/links.css', '/reading.js'];

function concurrentSite(order, burst = false) {
  const site = publication();
  site.order = order;
  site.burst = burst;
  const extra = files.slice(2, order.length).map(path => path.endsWith('.css')
    ? '<link rel="stylesheet" href="' + path + '">'
    : '<script defer src="' + path + '"></script>').join('');
  const extend = html => html.replace('</head>', extra + '</head>');
  site.body = extend(site.body);
  site.article = extend(site.article);
  site.scripts['/alpine'].body = extend(site.scripts['/alpine'].body);
  // The deferred scripts must still run in declaration order. The cascade
  // reveals the links only after both enhancements have run.
  site.styles['/layout.css'] = '.enhanced nav a, .enhanced article a { display: none; }';
  if (order.length === 4) site.styles['/layout.css'] += '.enhanced.sections nav a, .enhanced.sections article a { display: inline; }';
  else site.styles['/links.css'] = '.enhanced.sections.reading nav a, .enhanced.sections.reading article a { display: inline; }';
  site.scripts['/sections.js'] = { headers: { 'content-type': 'text/javascript' },
    body: 'if (!document.documentElement.classList.contains("enhanced")) throw Error(); document.documentElement.classList.add("sections");' };
  site.scripts['/reading.js'] = { headers: { 'content-type': 'text/javascript' },
    body: 'if (!document.documentElement.classList.contains("sections")) throw Error(); document.documentElement.classList.add("reading");' };
  return site;
}

const prepare = (t, perKind = 1) => trialGuest(t, (insert, edit) => configure(insert, edit, perKind));

function host(net, site) {
  const hostname = new URL(start).hostname;
  assert.deepEqual([...new Set(net.lookups)], [hostname + '.']);
  assert(net.connections.every(c => c.servername === hostname));
  const allowed = [...pages, ...(site.order?.flat() ?? [style, script])];
  assert(net.requests.every(path => allowed.includes(path)));
}

async function explore(t, app, site, omit, ordinary = false) {
  const net = Object.assign(transport(t.mock), site);
  if (site.order) scheduleAssets(net, site.order, new URL(start).origin, hash, site.burst);
  const preview = await app('explorepreview', { url: start, brief });
  assert.equal(preview.problem, undefined);
  assert.deepEqual(net.lookups, []);
  if (!ordinary) process.once('trial-withheld', probe => { probe.omit = omit; });
  const allow = () => app('exploreallow', { token: preview.token });
  const visit = await allow();
  await assert.rejects(allow());
  host(net, site);
  t.diagnostic(JSON.stringify({ visit: visit.status, at: visit.refusal?.stop ?? visit.boundary ?? visit.reason,
    steps: visit.confirmed.length, requests: net.requests.length, elapsed: visit.browserMs }));
  assert(!JSON.stringify(visit).includes(external));
  assert.deepEqual((await app('home')).saved, []);
  return { visit, net };
}

function verified(result, net, site) {
  const order = site?.order ?? [style, script];
  const n = order.length / 2;
  assert.deepEqual(result.coverage, limitedCoverage(n));
  assert.deepEqual(result.firstParty, { documents: 3, parsed: 3 * n, scriptLoads: 3 * n, styleLoads: 3 * n });
  assert.deepEqual(result.refusal, { pages: 3, denied: 1, failed: 1, network: 1, errors: 1, clicks: 2, anchors: 2 });
  const width = order.length + 1;
  const count = pages.length * width;
  assert.deepEqual([result.requests, result.idPauses, result.idResponses], [count, count, count]);
  assert.equal(net.connections.length, count);
  for (const [i, path] of pages.entries()) {
    assert.equal(net.requests[i * width], path);
    assert.deepEqual(net.requests.slice(i * width + 1, (i + 1) * width).sort(), order.toSorted());
  }
  if (site?.order) verifyOrder(net, site, pages);
}

async function replay(t, app, saved, site, omit) {
  const preview = await app('export', saved);
  const coverage = Array.isArray(site.order?.[0]) ? saved.coverage : limitedCoverage(site.order ? site.order.length / 2 : 1);
  assert.deepEqual(preview.coverage, coverage);
  const { cwd, contents } = await extract(t, app, preview);
  for (const secret of [external, 'fresh-marker', js, css]) assert(!contents.includes(secret));
  const read = path => JSON.parse(readFileSync(join(cwd, path)));
  const { plan } = read('replay.json');
  assert.deepEqual(read('coverage.json').coverage, coverage);
  assert.equal(plan.assetDigests.length, 3);
  assert.equal(new Set(plan.assetDigests.map(pin => pin.document)).size, 3);
  const disclosure = JSON.stringify([saved, preview, app.handoff(saved.key)]);
  if (site.offsite) {
    assert(readFileSync(join(cwd, 'README.txt'), 'utf8').includes(coverage.notice));
    for (const url of site.offsite.flat()) {
      assert(!contents.includes(url));
      assert(!disclosure.includes(url));
    }
    for (const { blocked } of plan.assetDigests) {
      for (const { digest } of blocked) assert(!disclosure.includes(digest));
    }
  }
  if (site.order) {
    for (const path of site.order.flat()) assert(!disclosure.includes(path));
  }
  for (const pin of plan.assetDigests) {
    for (const digest of Object.values(pin).flat()) assert(!disclosure.includes(digest));
  }
  simulateDocuments(cwd, site.body, site.article, false, site.styles, site.scripts, site.viewport);
  appendFileSync(join(cwd, 'playwright.config.mjs'), [
    '', "import { writeFileSync } from 'node:fs';",
    'const sent = [];',
    "import { hash } from 'node:crypto';",
    site.order ? '(' + scheduleAssets + ')(state, ' + JSON.stringify(site.order) + ', ' +
      JSON.stringify(new URL(start).origin) + ', hash, ' + Boolean(site.burst) + ');' : '',
    // Change the shared file only after navigation to exercise page binding.
    'let changed = false;',
    site.later ? 'state.onRequest = () => { if (state.requests.at(-1) === "/alpine") {' +
      (site.later === script ? 'state.scripts["/site.js"].body += " ";' : 'state.styles["/screen.css"] += " ";') +
      'changed = true; } };' : '',
    'process.once("trial-assets", session => session.on("trial-delivery", (_, url) => sent.push(new URL(url).pathname)));',
    'process.once("trial-withheld", probe => {',
    '  probe.omit = ' + JSON.stringify(omit) + ';',
    '  process.once("exit", () => writeFileSync("observed.json", JSON.stringify({',
    '    lookups: state.lookups, requests: state.requests, sent, changed, traffic: state.traffic,',
    '    connections: state.connections.map(({ servername }) => ({ servername }))',
    '  })));',
    '});', '',
  ].join('\n'));
  let result;
  try { result = await replayExtraction(cwd); }
  catch (error) {
    if (error.code !== 1 || !/^indeterminate /.test(error.stdout)) throw error;
    result = replayResult(cwd);
  }
  const net = read('observed.json');
  assert.equal(net.changed, Boolean(site.later));
  host(net, site);
  t.diagnostic(JSON.stringify({ replay: result.unassisted.outcome, at: result.refusal?.stop ?? result.boundary,
    steps: result.unassisted.confirmed.length, requests: net.requests.length, elapsed: result.elapsedMs }));
  assert(!JSON.stringify(result).includes(external));
  return { result, net };
}

test('limited coverage checks active pages again in an independently extracted ZIP', async t => {
  const make = await prepare(t);
  const app = make(t);
  const { visit, net } = await explore(t, app, publication());
  assert.equal(visit.status, 'complete', visit.reason);
  verified(visit, net);
  assert.deepEqual(visit.confirmed.map(step => [step.control.name, step.url, step.shows.name]), [
    ['Guides', start + 'article', 'Guides'],
    ['Alpine Trails', start + 'alpine', 'Alpine Trails'],
  ]);
  const saved = await app('approve', { token: visit.approve });
  assert.deepEqual(saved.coverage, limitedCoverage(1));
  const packet = app.handoff(saved.key);
  assert.throws(() => app.handoff(saved.key, { ...packet, coverage: limitedCoverage() }), /handoff mismatch/);
  assert.deepEqual(packet.coverage, limitedCoverage(1));
  assert(packet.steps.every(step => step.observed.keyboardActivation === 'unmeasured'));
  assert(!JSON.stringify(packet).includes(external));
  const fresh = await replay(t, app, saved, publication());
  assert.equal(fresh.result.unassisted.outcome, 'limited');
  verified(fresh.result, fresh.net);
  assert.deepEqual(fresh.net.sent.sort(), fresh.net.requests.toSorted());
});

test('incomplete or conflicting first-party evidence stops before a new grant', async t => {
  const make = await prepare(t);
  const app = make(t);
  const { visit } = await explore(t, app, publication());
  const saved = await app('approve', { token: visit.approve });
  await rejectPlanChanges(t, app, saved, [
    plan => { delete plan.assetDigests; },
    plan => { plan.assetDigests.pop(); },
    plan => { delete plan.assetDigests[1].script; },
    plan => { plan.assetDigests[2].stylesheet[0] = '0'.repeat(64); },
    plan => { plan.coverage = limitedCoverage(); },
  ]);
});

async function rejectPlanChanges(t, app, saved, changes) {
  const { cwd } = await extract(t, app, await app('export', saved));
  const path = join(cwd, 'replay.json');
  const original = JSON.parse(readFileSync(path));
  for (const change of changes) {
    const copy = structuredClone(original);
    change(copy.plan);
    writeFileSync(path, JSON.stringify(copy));
    assert.throws(() => execFileSync(process.execPath, ['replay.mjs', '--allow-once', 'browser'],
      { cwd, env: {}, stdio: 'pipe' }), /AssertionError/);
    assert(!existsSync(join(cwd, 'runs')));
  }
}

test('active page limitations precede approval and export by keyboard and Virtual', t =>
  reviewCoverage(t, publication(), brief, 1));

test('ordinary and plain-document guests retain their stops on the same active page', async t => {
  const plain = await trialGuest(t, configure);
  for (const ordinary of [true, false]) await t.test(ordinary ? 'ordinary' : 'plain', async child => {
    const app = ordinary ? workspace(temporary(child), { allowDiscovery: true, prepared: [] }) : plain(child);
    if (ordinary) child.after(app.close);
    const { visit } = await explore(child, app, publication(), undefined, ordinary);
    assert.equal(visit.status, 'interrupted');
    assert.equal(ordinary ? visit.boundary : visit.refusal.stop, ordinary ? 'origin' : 'inert');
    assert.deepEqual(visit.confirmed, []);
    assert.equal(visit.coverage, undefined);
    assert.equal(visit.approve, undefined);
  });
});

const foreignStyle = site => { site.body = site.body.replace(style, 'https://assets.example.org/screen.css'); };
const missing = [
  ['no external declaration', site => { site.body = site.body.replace(declaration, ''); }, 'missing'],
  ['second external script', site => { site.body = site.body.replace(declaration, declaration.repeat(2)); }, 'inert'],
  ['missing deferred script', site => { site.body = site.body.replace('<script defer src="/site.js"></script>', ''); }, 'assetCount'],
  ['extra stylesheet', site => { site.body = site.body.replace('</head>', '<link rel="stylesheet" href="/other.css"></head>'); }, 'assetCount'],
  ['missing script failure', null, 'incomplete', 'request'],
  ['missing native failure', null, 'incomplete', 'network'],
  ['missing element error', null, 'incomplete', 'element'],
  ['missing script load', null, 'scriptLoad', 'script'],
  ['missing stylesheet load', null, 'styleLoad', 'stylesheet'],
];

test('active pages cannot bypass the refusal, asset or interaction requirements', async t => {
  const make = await prepare(t);
  for (const [name, change, reason, omit] of [
    ...missing,
    ['off-site stylesheet', foreignStyle, 'assetScope'],
    ['off-site deferred script', site => { site.body = site.body.replace(script, external); }, 'assetScope'],
    ['protected path', site => { site.body = site.body.replace(script, '/checkout.js'); }, 'assetScope'],
    ['inline handler', site => { site.body = site.body.replace('<body>', '<body onload="void 0">'); }, 'inert'],
    ['another script requested by code', site => {
      site.scripts[script].body += 'const other = document.createElement("script"); other.src = "https://cdn.example.org/more.js"; document.head.append(other);';
    }],
    ['external CSS import', site => { site.styles[style] = '@import "https://cdn.example.org/other.css";' + css; }],
    ['script response denied', site => { site.scripts[script].status = 403; }],
    ['wrong script type', site => { site.scripts[script].headers['content-type'] = 'text/html'; }],
    ['synthetic readiness event', site => {
      site.scripts[script].body += 'document.dispatchEvent(new Event("DOMContentLoaded", { bubbles: true }));';
    }, 'element'],
    ['synthetic load event', site => {
      site.scripts[script].body += 'document.currentScript.dispatchEvent(new Event("load"));';
    }, 'element'],
    ['unrelated script error', site => { site.scripts[script].body += 'throw Error();'; }],
    ['dynamic evaluation blocked', site => { site.scripts[script].body += 'eval("void 0");'; }],
    ['application changes destination', site => { site.scripts[script].body += 'document.links[1].href = "/other";'; }, 'rendered'],
    ['application changes heading', site => { site.scripts[script].body += 'document.querySelector("h1").textContent = "Other";'; }, 'rendered'],
    ['late target change', site => {
      site.scripts[script].body += 'addEventListener("pointerdown", () => { document.links[1].href = "/other"; });';
    }],
    ['application cancels click', site => {
      site.scripts[script].body += 'document.links[1].addEventListener("click", event => event.preventDefault());';
    }],
    ['script leaves navigation hidden', site => { site.scripts[script].body = 'void 0'; }],
    ['stylesheet hides navigation', site => { site.styles[style] += 'nav { display: none }'; }],
  ]) await t.test(name, async child => {
    const site = publication();
    change?.(site);
    const { visit, net } = await explore(child, make(child), site, omit);
    assert.equal(visit.status, 'interrupted');
    assert.deepEqual(visit.confirmed, []);
    assert.equal(visit.approve, undefined);
    assert(!net.requests.includes('/article'));
    if (reason) assert.equal(visit.refusal.stop, reason);
    if (omit) assert.equal(visit.coverage, undefined);
  });
});

test('every extraction rechecks each file before delivery and verifies the browser events again', async t => {
  const make = await prepare(t);
  const app = make(t);
  const { visit, net } = await explore(t, app, publication());
  verified(visit, net);
  const saved = await app('approve', { token: visit.approve });
  for (const [name, change, reason, omit, withheld, steps = 0] of [
    // Changed file counts now pass the inert parse. The reviewed start
    // document still has to match before considering its inventory.
    ...missing.map(([name, change, reason, omit]) =>
      [name, change, reason === 'assetCount' ? 'review' : reason, omit]),
    ['off-site stylesheet', foreignStyle, 'review', null, '/'],
    ['changed refusal', site => { site.body = site.body.replace('extra.js', 'other.js'); }, 'review', null, '/'],
    ['script bytes', site => { site.scripts[script].body += ' '; }, 'assetChanged', null, script],
    ['script media type', site => { site.scripts[script].headers['content-type'] = 'application/javascript'; }, 'assetChanged', null, script],
    ['stylesheet bytes', site => { site.styles[style] += ' '; }, 'assetChanged', null, style],
    ['new script path', site => { site.body = site.body.replace(script, '/other.js'); }, 'review', null, '/'],
    ['changed article link', site => { site.article = site.article.replace('/alpine', '/other'); }, 'pageChanged', null, '/article'],
    ['new dependency on arrival', site => { site.article = site.article.replace('</title>', '</title>' + declaration); }, 'additional', null, '/article'],
    ['changed arrival heading', site => {
      site.scripts['/alpine'].body = site.scripts['/alpine'].body.replace('<h1>Alpine Trails', '<h1>Other');
    }, 'pageChanged', null, '/alpine', 1],
    ['same CSS address, new bytes on last page', site => { site.later = style; }, 'assetChanged', null, style, 1],
    ['same script address, new bytes on last page', site => { site.later = script; }, 'assetChanged', null, script, 1],
  ]) await t.test(name, async child => {
    const site = publication();
    change?.(site);
    const { result, net } = await replay(child, app, saved, site, omit);
    assert.equal(result.unassisted.outcome, 'indeterminate');
    assert.deepEqual(result.unassisted.confirmed, ['step-1'].slice(0, steps));
    assert.equal(result.refusal.stop, reason);
    if (!result.firstParty.documents) assert.equal(result.coverage, undefined);
    if (withheld) {
      const matches = paths => paths.filter(path => path === withheld).length;
      assert.equal(matches(net.requests), site.later ? 3 : 1);
      assert.equal(matches(net.sent), matches(net.requests) - 1);
    }
  });
});

// Successful comparisons of the bytes cannot qualify a different browser
// interaction. Change only the viewport in these independently run copies.
test('identical files still require the requested controls, clicks and arrivals', async t => {
  const make = await prepare(t);
  const app = make(t);
  const site = publication();
  site.styles[style] += '@media (max-width: 480px) { nav { display: none; } }';
  site.scripts[script].body += [
    'if (innerWidth < 700 && location.pathname === "/article") {',
    '  document.querySelector("article:last-child a").onclick = event => event.preventDefault();',
    '}',
    'if (innerWidth < 900 && location.pathname === "/alpine") {',
    '  document.querySelector("h1").textContent = "Highlights";',
    '}',
  ].join('\n');
  const { visit, net } = await explore(t, app, site);
  verified(visit, net);
  const saved = await app('approve', { token: visit.approve });
  for (const [width, documents, steps] of [[1024, 3, 2], [800, 3, 1], [640, 2, 1], [375, 1, 0]]) {
    await t.test(width + ' CSS pixels', async child => {
      const fresh = await replay(child, app, saved, { ...site, viewport: { width, height: 800 } });
      const { result } = fresh;
      assert.equal(result.environment.viewport.width, width);
      assert.deepEqual(fresh.net.sent.sort(), fresh.net.requests.toSorted());
      assert.equal(fresh.net.sent.length, documents * 3);
      assert.deepEqual(result.unassisted.confirmed, ['step-1', 'step-2'].slice(0, steps));
      assert.equal(result.unassisted.outcome, steps === 2 ? 'limited' : 'indeterminate');
      if (steps === 2) verified(result, fresh.net);
      if (width === 800) assert.equal(result.refusal.stop, 'rendered');
      if (width === 640) assert.deepEqual([result.refusal.clicks, result.refusal.anchors], [2, 1]);
      if (width === 375) assert.equal(result.refusal.clicks, 0);
    });
  }
});

test('concurrent files overlap on each page and reverse delivery in a fresh ZIP', async t => {
  const make = await prepare(t, 3);
  const app = make(t);
  const site = concurrentSite(files);
  const { visit, net } = await explore(t, app, site);
  assert.equal(visit.status, 'complete', visit.reason);
  verified(visit, net, site);
  assert.deepEqual(visit.confirmed.map(step => [step.control.name, step.url, step.shows.name]), [
    ['Guides', start + 'article', 'Guides'],
    ['Alpine Trails', start + 'alpine', 'Alpine Trails'],
  ]);
  const saved = await app('approve', { token: visit.approve });
  assert.deepEqual(saved.coverage, limitedCoverage(3));
  const packet = app.handoff(saved.key);
  assert.deepEqual(packet.coverage, saved.coverage);
  assert.throws(() => app.handoff(saved.key, { ...packet, coverage: limitedCoverage(1) }), /handoff mismatch/);
  assert(packet.steps.every(step => step.observed.keyboardActivation === 'unmeasured'));
  const reversed = concurrentSite(files.toReversed());
  const fresh = await replay(t, app, saved, reversed);
  assert.equal(fresh.result.unassisted.outcome, 'limited');
  verified(fresh.result, fresh.net, reversed);
  assert.deepEqual(fresh.net.traffic.map(g => g.received), net.traffic.map(g => g.received.toReversed()));
  t.diagnostic(JSON.stringify({ stylesAfterReady: fresh.net.traffic.map(g => g.stylesAfterReady) }));
  await rejectPlanChanges(t, app, saved, [
    plan => { plan.assetDigests[1].script.splice(1, 1); },
    plan => { plan.assetDigests[2].stylesheet.reverse(); },
    plan => { plan.assetDigests[0].script[2] = plan.assetDigests[0].script[0]; },
    plan => { plan.coverage = limitedCoverage(1); },
  ]);
});

for (const perKind of [2, 3]) test('concurrent files released together with ' + perKind + ' of each kind', async t => {
  const make = await prepare(t, perKind);
  const app = make(t);
  const order = files.slice(0, perKind * 2);
  const site = concurrentSite(order, true);
  const { visit, net } = await explore(t, app, site);
  assert.equal(visit.status, 'complete', visit.reason);
  verified(visit, net, site);
  const saved = await app('approve', { token: visit.approve });
  const fresh = await replay(t, app, saved, concurrentSite(order, true));
  assert.equal(fresh.result.unassisted.outcome, 'limited');
  verified(fresh.result, fresh.net, site);
});

test('concurrent files retain the limitation before approval and export by keyboard and Virtual', t =>
  reviewCoverage(t, concurrentSite(files), brief, 3));

test('concurrent declarations and load evidence must identify every individual file', async t => {
  const make = await prepare(t, 3);
  for (const [name, reason, change, omit] of [
    ['duplicate script', 'assetDuplicate', site => { site.body = site.body.replace('/reading.js', '/sections.js'); }],
    ['duplicate stylesheet', 'assetDuplicate', site => { site.body = site.body.replace('/links.css', '/layout.css'); }],
    ['extra script', 'inert', site => { site.body = site.body.replace('</head>', '<script defer src="/other.js"></script></head>'); }],
    ['missing pair', 'assetCount', site => { site.body = concurrentSite(files.slice(0, 4)).body; }],
    ['external script in deferred group', 'assetScope', site => { site.body = site.body.replace('/sections.js', external); }],
    ['external stylesheet', 'assetScope', foreignStyle],
    ['another blocking external script', 'inert', site => { site.body = site.body.replace(declaration, declaration.repeat(2)); }],
    ['replaced loaded script element', 'element', site => {
      site.scripts['/reading.js'].body += 'const previous = document.querySelector("script[defer]"); previous.replaceWith(previous.cloneNode(true));';
    }],
    ['unconfirmed external refusal', 'incomplete', null, 'network'],
    ['middle script lacks load', 'scriptLoad', null, 'script:1'],
    ['last stylesheet lacks load', 'styleLoad', null, 'stylesheet:2'],
  ]) await t.test(name, async child => {
    const site = concurrentSite(files);
    change?.(site);
    const { visit, net } = await explore(child, make(child), site, omit);
    assert.equal(visit.status, 'interrupted');
    assert.equal(visit.refusal.stop, reason);
    assert.deepEqual(visit.confirmed, []);
    assert.equal(visit.approve, undefined);
    assert.equal(visit.coverage, undefined);
    if (omit || reason === 'element') verifyOrder(net, site, ['/'], visit.refusal.stop);
    else assert.deepEqual(net.requests, ['/']);
  });
});

test('concurrent ZIP replays withhold a conflicting member and stop on missing evidence', async t => {
  const make = await prepare(t, 3);
  const app = make(t);
  const original = concurrentSite(files);
  const { visit, net } = await explore(t, app, original);
  verified(visit, net, original);
  const saved = await app('approve', { token: visit.approve });
  const reverse = files.toReversed();
  for (const [name, change, withheld, omit] of [
    ...files.map(path => ['changed ' + path, site => {
      if (path.endsWith('.js')) site.scripts[path].body += ' ';
      else site.styles[path] += ' ';
    }, path]),
    ['swapped script bodies', site => {
      [site.scripts[script], site.scripts['/sections.js']] = [site.scripts['/sections.js'], site.scripts[script]];
    }, '/sections.js'],
    ['swapped stylesheet bodies', site => {
      [site.styles[style], site.styles['/layout.css']] = [site.styles['/layout.css'], site.styles[style]];
    }, '/layout.css'],
    ['identical script bytes with changed type', site => {
      site.scripts['/sections.js'].headers['content-type'] = 'application/javascript';
    }, '/sections.js'],
    ['same script path on arrival', site => { site.later = script; }, script],
    ['same stylesheet path on arrival', site => { site.later = style; }, style],
    ['missing one trusted script load', null, null, 'script:1'],
    ['missing one trusted stylesheet load', null, null, 'stylesheet:1'],
    ['missing the final stylesheet report in reverse delivery', null, null, 'stylesheet:0'],
    ['external refusal lacks browser evidence', null, null, 'network'],
  ]) await t.test(name, async child => {
    const site = concurrentSite(reverse);
    change?.(site);
    const { result, net } = await replay(child, app, saved, site, omit);
    assert.equal(result.unassisted.outcome, 'indeterminate');
    assert.deepEqual(result.unassisted.confirmed, site.later ? ['step-1'] : []);
    if (!site.later) assert.equal(result.coverage, undefined);
    const group = net.traffic.at(-1);
    assert.equal(group.path, site.later ? '/alpine' : '/');
    assert.equal(group.peak, reverse.length);
    if (withheld) {
      assert.equal(result.refusal.stop, 'assetChanged');
      const i = reverse.indexOf(withheld);
      assert.deepEqual(group.replies, reverse.slice(0, i + 1));
      assert.deepEqual(group.sent, reverse.slice(0, i));
      assert.deepEqual(group.received, group.sent);
    } else {
      const reason = omit === 'network' ? 'incomplete' : omit.startsWith('script:') ? 'scriptLoad' : 'styleLoad';
      assert.equal(result.refusal.stop, reason);
      verifyOrder(net, site, ['/']);
    }
  });
});

test('concurrent ZIP checks the loaded elements even with identical files', async t => {
  const make = await prepare(t, 3);
  const app = make(t);
  const site = concurrentSite(files);
  site.scripts['/reading.js'].body += [
    'if (innerWidth < 700 && location.pathname === "/alpine") {',
    '  const earlier = document.querySelector("script[defer]");',
    '  earlier.replaceWith(earlier.cloneNode(true));',
    '}',
  ].join('\n');
  const { visit, net } = await explore(t, app, site);
  verified(visit, net, site);
  const saved = await app('approve', { token: visit.approve });
  const narrow = { ...site, order: files.toReversed(), viewport: { width: 640, height: 800 } };
  const fresh = await replay(t, app, saved, narrow);
  verifyOrder(fresh.net, narrow, pages, fresh.result.refusal.stop);
  assert.equal(fresh.result.refusal.stop, 'element');
  assert.equal(fresh.result.unassisted.outcome, 'indeterminate');
  assert.deepEqual(fresh.result.unassisted.confirmed, ['step-1']);
});

// #361. Only the simulated host and passive test witness know these lists.
// The same trial guest must derive each inventory from its document.
const mixed = [[style, script, '/layout.css'], [script, style, '/sections.js', '/reading.js'], []];
const separate = [[script, '/sections.js', '/reading.js'], [style, '/layout.css', '/links.css'], [script]];

function varyingSite(rows, reverse = false) {
  const site = concurrentSite(files);
  site.order = rows.map(row => reverse ? row.toReversed() : row);
  // Keep the shared files byte-identical across all pages, including pages
  // with no script, or no stylesheet, to distinguish scope from visibility.
  site.styles[style] = 'body { margin: auto; max-width: 65ch; }';
  site.styles['/layout.css'] = 'article { line-height: 1.5; }';
  site.styles['/links.css'] = 'a:focus-visible { outline: 3px solid currentColor; }';
  function replace(html, row) {
    const tags = row.map(path => path.endsWith('.css') ? '<link rel="stylesheet" href="' + path + '">' :
      '<script defer src="' + path + '"></script>').join('');
    return html.replace(/<link rel="stylesheet".*<\/head>/, tags + '</head>');
  }
  site.body = replace(site.body, rows[0]);
  site.article = replace(site.article, rows[1]);
  site.scripts['/alpine'].body = replace(site.scripts['/alpine'].body, rows[2]);
  return site;
}

function checkPages(result, net, site) {
  const inventory = site.order.map(row => ({
    scripts: row.filter(path => path.endsWith('.js')).length,
    stylesheets: row.filter(path => path.endsWith('.css')).length,
  }));
  assert.deepEqual(result.coverage.firstPartyByPage, inventory);
  assert.equal(result.coverage.level, 'limited');
  const scripts = inventory.reduce((n, item) => n + item.scripts, 0);
  const styles = inventory.reduce((n, item) => n + item.stylesheets, 0);
  assert.deepEqual(result.firstParty, { documents: 3, parsed: scripts, scriptLoads: scripts, styleLoads: styles, byPage: inventory });
  if (site.offsite) checkRefusals(result, net, site.offsite);
  else assert.deepEqual(result.refusal, { pages: 3, denied: 1, failed: 1, network: 1, errors: 1, clicks: 2, anchors: 2 });
  const count = 3 + scripts + styles;
  assert.deepEqual([result.requests, result.idPauses, result.idResponses, net.connections.length], Array(4).fill(count));
  verifyOrder(net, site, pages);
}

test('declared inventories follow the original HTML across pages and fresh ZIPs', async t => {
  const make = await prepare(t, 'declared');
  for (const [name, rows] of [
    ['unequal counts and empty destination', mixed],
    ['script-only and stylesheet-only pages', separate],
    ['empty starting page and no scripts', [[], [style], []]],
    ['no first-party dependencies', [[], [], []]],
    ['no stylesheets', [[script], [], [script, '/sections.js']]],
    ['full page, empty middle and reused files', [files, [], [style, script]]],
  ]) await t.test(name, async child => {
    const app = make(child);
    const site = varyingSite(rows);
    const { visit, net } = await explore(child, app, site);
    assert.equal(visit.status, 'complete', visit.refusal.stop);
    checkPages(visit, net, site);
    assert.deepEqual(visit.confirmed.map(step => [step.control.name, step.url, step.shows.name]), [
      ['Guides', start + 'article', 'Guides'], ['Alpine Trails', start + 'alpine', 'Alpine Trails'],
    ]);
    const saved = await app('approve', { token: visit.approve });
    assert.deepEqual(saved.coverage, visit.coverage);
    assert.deepEqual(app.handoff(saved.key).coverage, saved.coverage);
    const reversed = varyingSite(rows, true);
    const fresh = await replay(child, app, saved, reversed);
    assert.equal(fresh.result.unassisted.outcome, 'limited');
    assert.deepEqual(fresh.result.unassisted.confirmed, ['step-1', 'step-2']);
    assert.deepEqual(fresh.result.coverage, saved.coverage);
    checkPages(fresh.result, fresh.net, reversed);
  });
});

test('declared inventories show the limit then disclose the measured counts by keyboard and Virtual', t =>
  reviewCoverage(t, varyingSite(mixed), brief, 'declared'));

test('declared inventories reject unsafe or excessive declarations before releasing the page', async t => {
  const make = await prepare(t, 'declared');
  for (const [name, row, reason] of [
    ['four scripts only', [script, '/sections.js', '/reading.js', '/four.js'], 'inert'],
    ['four stylesheets only', [style, '/links.css', '/layout.css', '/four.css'], 'inert'],
    ['repeated script', [script, script], 'assetDuplicate'],
    ['repeated stylesheet', [style, style], 'assetDuplicate'],
    ['foreign deferred script', ['https://assets.example.org/foreign.js'], 'assetScope'],
    ['foreign stylesheet', ['https://assets.example.org/foreign.css'], 'assetScope'],
    ['protected path', ['/checkout.js'], 'assetScope'],
  ]) await t.test(name, async child => {
    const { visit, net } = await explore(child, make(child), varyingSite([row, [], []]));
    assert.equal(visit.status, 'interrupted');
    assert.equal(visit.refusal.stop, reason);
    assert.equal(visit.approve, undefined);
    assert.equal(visit.coverage, undefined);
    assert.deepEqual(net.requests, ['/']);
    assert.equal(net.traffic[0].document, undefined);
  });
});

test('declared inventories cannot use rendered changes or earlier files to authorize new requests', async t => {
  const make = await prepare(t, 'declared');
  for (const [name, change, check] of [
    ['reorder script relative to styles', site => {
      site.scripts[script].body += 'document.head.insertBefore(document.currentScript, document.querySelector("link"));';
    }, visit => assert.equal(visit.refusal.stop, 'rendered')],
    ['request a previously declared stylesheet on another page', site => {
      site.scripts[script].body += [
        'if (location.pathname === "/article") {',
        ' const extra = document.createElement("link"); extra.rel = "stylesheet";',
        ' extra.href = "/layout.css"; document.head.append(extra);',
        '}',
      ].join('\n');
    }, (visit, net) => {
      assert.equal(net.traffic.at(-1).path, '/article');
      assert.equal(net.requests.filter(path => path === '/layout.css').length, 1);
    }],
    ['response over the per-file limit', site => { site.styles[style] = ' '.repeat(2 * 1024 * 1024 + 1); },
      (visit, net) => {
        assert.equal(visit.boundary, 'size');
        assert.deepEqual(net.traffic[0].sent, []);
      }],
  ]) await t.test(name, async child => {
    const site = varyingSite(mixed);
    change(site);
    const { visit, net } = await explore(child, make(child), site);
    assert.equal(visit.status, 'interrupted');
    assert.equal(visit.approve, undefined);
    assert.deepEqual(visit.confirmed, []);
    check(visit, net);
  });
});

test('declared inventories keep one byte budget across different page shapes', async t => {
  const make = await prepare(t, 'declared');
  const site = varyingSite(mixed);
  // Seven files are each below 2 MiB. The seventh exceeds 12 MiB only
  // when both pages and both deliveries of the shared files count.
  for (const path of new Set(mixed.flat())) {
    if (path.endsWith('.js')) site.scripts[path].body = site.scripts[path].body.padEnd(1900000);
    else site.styles[path] = site.styles[path].padEnd(1900000);
  }
  const { visit, net } = await explore(t, make(t), site);
  assert.equal(visit.status, 'interrupted');
  assert.equal(visit.boundary, 'size');
  assert.equal(visit.approve, undefined);
  assert.deepEqual(visit.confirmed, []);
  assert.deepEqual(net.traffic.map(group => group.sent), [mixed[0], mixed[1].slice(0, -1)]);
});

test('declared inventories bind every page and every empty list before fresh ZIP replay', async t => {
  const make = await prepare(t, 'declared');
  const app = make(t);
  const original = varyingSite(mixed);
  const { visit, net } = await explore(t, app, original);
  checkPages(visit, net, original);
  const saved = await app('approve', { token: visit.approve });
  const packet = app.handoff(saved.key);
  const changed = structuredClone(packet);
  changed.coverage.firstPartyByPage.reverse();
  assert.throws(() => app.handoff(saved.key, changed), /handoff mismatch/);
  await rejectPlanChanges(t, app, saved, [
    plan => { delete plan.assetDigests[2].stylesheet; },
    plan => { plan.assetDigests[2].script.push(plan.assetDigests[0].script[0]); },
    plan => { plan.assetDigests[1].script.push('0'.repeat(64)); },
    plan => { plan.assetDigests[1].script.reverse(); },
    plan => { plan.assetDigests.reverse(); },
    plan => { plan.coverage.firstPartyByPage.reverse(); },
    plan => { plan.coverage = limitedCoverage(1); },
  ]);
  for (const [name, rows, stop, blocked, steps] of [
    ['one fewer stylesheet at start', [[style, script], mixed[1], []], 'review', '/', 0],
    ['one fewer script on arrival', [mixed[0], mixed[1].slice(0, -1), []], 'pageChanged', '/article', 0],
    ['same totals across different pages', [mixed[0], mixed[1].slice(0, -1), ['/reading.js']], 'pageChanged', '/article', 0],
    ['changed declaration order', [mixed[0], mixed[1].toReversed(), []], 'pageChanged', '/article', 0],
    ['previous file introduced on empty page', [mixed[0], mixed[1], [style]], 'pageChanged', '/alpine', 1],
    ['over limit on last page', [mixed[0], mixed[1], [script, '/sections.js', '/reading.js', '/four.js']], 'inert', '/alpine', 1],
  ]) await t.test(name, async child => {
    const { result, net } = await replay(child, app, saved, varyingSite(rows, true));
    assert.equal(result.unassisted.outcome, 'indeterminate');
    assert.equal(result.refusal.stop, stop);
    assert.deepEqual(result.unassisted.confirmed, ['step-1'].slice(0, steps));
    assert.equal(net.requests.at(-1), blocked);
    assert(!net.sent.includes(blocked));
    assert.equal(result.firstParty.documents, pages.indexOf(blocked));
  });
  for (const [name, change, omit, stop] of [
    ['different script bytes', site => { site.scripts['/reading.js'].body += ' '; }, null, 'assetChanged'],
    ['different stylesheet bytes', site => { site.styles['/layout.css'] += ' '; }, null, 'assetChanged'],
    ['missing load only on second page', null, 'script:2', 'scriptLoad'],
    ['missing external refusal', null, 'network', 'incomplete'],
  ]) await t.test(name, async child => {
    const site = varyingSite(mixed, true);
    change?.(site);
    const { result, net } = await replay(child, app, saved, site, omit);
    assert.equal(result.unassisted.outcome, 'indeterminate');
    assert.equal(result.refusal.stop, stop);
    assert.deepEqual(result.unassisted.confirmed, []);
    if (change) {
      const group = net.traffic.at(-1);
      assert.deepEqual(group.replies, [site.order[net.traffic.length - 1][0]]);
      assert.deepEqual(group.sent, []);
      assert.deepEqual(group.received, []);
    }
    if (omit === 'script:2') assert.deepEqual(result.firstParty.byPage, [{ scripts: 1, stylesheets: 2 }]);
    if (omit === 'network') assert.equal(result.coverage, undefined);
  });
});

// #363. The simulated host knows the declarations. No list, URL or prior
// browser report is supplied to the guest as a reason to accept a refusal.
const other = 'https://static.example.org/extra.js';
const theme = 'https://assets.example.org/theme.css';
const print = 'https://static.example.org/theme.css';
const offsite = [[external, theme, other, print], [print, external], [other, theme]];

function mixedRefusals(rows = offsite, reverse = false) {
  const site = varyingSite([[style, script], [script, style], [style, script]], reverse);
  site.offsite = rows;
  function include(html, row) {
    const tags = row.map(url => url.endsWith('.css') ? '<link rel="stylesheet" href="' + url + '">' :
      '<script src="' + url + '"></script>').join('');
    return html.replace(declaration, '').replace('</title>', '</title>' + tags);
  }
  site.body = include(site.body, rows[0]);
  site.article = include(site.article, rows[1]);
  site.scripts['/alpine'].body = include(site.scripts['/alpine'].body, rows[2]);
  return site;
}

function checkRefusals(result, net, rows) {
  const byPage = rows.map(row => row.map(url => url.endsWith('.js') ? 'script' : 'stylesheet'));
  const total = rows.flat().length;
  assert.deepEqual(result.refusal, { pages: rows.length, denied: total, failed: total, network: total, errors: total,
    clicks: 2, anchors: 2, byPage });
  assert.deepEqual(result.coverage.blocked, byPage.flatMap((row, index) => row.map(resource => ({
    page: index + 1, resource, origin: 'external', decision: 'withheldBeforeLookup', count: 1,
  }))));
  assert.equal(result.coverage.actualImpact, 'unknown');
  assert.equal(result.coverage.keyboard, 'unmeasured');
  assert.equal(result.coverage.screenReader, 'unmeasured');
  assert.match(result.coverage.notice, /layout.*controls.*links.*Enter/);
  const ids = new Set();
  for (const [i, group] of net.traffic.entries()) {
    const refused = group.external ?? [];
    assert.deepEqual(refused.map(item => item.url).sort(), rows[i].toSorted());
    for (const item of refused) {
      assert.equal(item.type, item.url.endsWith('.js') ? 'Script' : 'Stylesheet');
      assert.equal(item.failures, 1);
      assert.equal(item.responses, 0);
      ids.add(item.id);
      assert(!JSON.stringify(result).includes(item.url));
    }
  }
  assert.equal(ids.size, total);
}

test('multiple external refusals have independent evidence on every page and in fresh ZIPs', async t => {
  const make = await prepare(t, 'multiple');
  for (const [name, rows] of [
    ['eight blocks across three pages', offsite],
    ['stylesheet first and no blocks on the middle page', [[theme, print], [], [external, other]]],
    ['same two addresses on all pages', pages.map(() => [external, theme])],
  ]) await t.test(name, async child => {
    const app = make(child);
    const site = mixedRefusals(rows);
    const { visit, net } = await explore(child, app, site);
    assert.equal(visit.status, 'complete', visit.refusal.stop);
    checkPages(visit, net, site);
    assert.deepEqual(visit.confirmed.map(step => [step.control.name, step.url, step.shows.name]), [
      ['Guides', start + 'article', 'Guides'], ['Alpine Trails', start + 'alpine', 'Alpine Trails'],
    ]);
    const saved = await app('approve', { token: visit.approve });
    assert.deepEqual(saved.coverage, visit.coverage);
    assert.deepEqual(app.handoff(saved.key).coverage, saved.coverage);
    const reversed = mixedRefusals(rows, true);
    const fresh = await replay(child, app, saved, reversed);
    assert.equal(fresh.result.unassisted.outcome, 'limited');
    assert.deepEqual(fresh.result.unassisted.confirmed, ['step-1', 'step-2']);
    assert.deepEqual(fresh.result.coverage, saved.coverage);
    checkPages(fresh.result, fresh.net, reversed);
  });
});

test('multiple external refusals disclose missing scripts and stylesheets by keyboard and Virtual', t =>
  reviewCoverage(t, mixedRefusals(), brief, 'multiple'));

test('multiple external refusals cannot share, skip or invent failure evidence', async t => {
  const make = await prepare(t, 'multiple');
  for (const channel of ['request', 'network', 'element']) {
    // The same page contains two distinct addresses for each kind.
    for (const position of [3, 4]) await t.test(channel + ' missing at ' + position, async child => {
      const { visit, net } = await explore(child, make(child), mixedRefusals(), channel + ':1:' + position);
      assert.equal(visit.status, 'interrupted');
      assert.equal(visit.refusal.stop, 'incomplete');
      assert.equal(visit.refusal.denied, 4);
      assert.deepEqual(visit.refusal.byPage, []);
      assert.deepEqual(visit.confirmed, []);
      assert.equal(visit.coverage, undefined);
      assert.equal(visit.approve, undefined);
      assert.equal(net.traffic.length, 1);
      assert.equal(net.traffic[0].external.filter(item => item.failures === 1 && !item.responses).length, 4);
    });
  }
  await t.test('duplicate native failure alongside a missing failure', async child => {
    process.once('trial-assets', session => {
      // Duplicate only a script failure. The omitted report belongs to a
      // stylesheet, independent of the order Chromium reports failures.
      function repeat(event) {
        if (event.type !== 'Script') return;
        session.off('Network.loadingFailed', repeat);
        session.emit('Network.loadingFailed', event);
      }
      session.on('Network.loadingFailed', repeat);
    });
    const { visit } = await explore(child, make(child), mixedRefusals(), 'network:1:4');
    assert.equal(visit.status, 'interrupted');
    assert.equal(visit.refusal.stop, 'network');
    assert.equal(visit.approve, undefined);
    assert.deepEqual(visit.confirmed, []);
  });
  for (const [name, code] of [
    ['replaced blocked element', 'const node = document.scripts[0]; node.replaceWith(node.cloneNode(true));'],
    ['synthetic stylesheet error', 'document.querySelector("link").dispatchEvent(new Event("error"));'],
    ['independent script exception', 'throw Error();'],
    ['dynamic evaluation', 'eval("void 0");'],
    ['undeclared external stylesheet', 'const link = document.createElement("link"); link.rel="stylesheet"; link.href="https://static.example.org/more.css"; document.head.append(link);'],
  ]) await t.test(name, async child => {
    const site = mixedRefusals();
    site.scripts[script].body += code;
    const { visit, net } = await explore(child, make(child), site);
    assert.equal(visit.status, 'interrupted');
    assert.equal(visit.approve, undefined);
    assert.deepEqual(visit.confirmed, []);
    assert.equal(net.traffic.length, 1);
  });
});

test('multiple external refusals stop on ambiguous or unsupported declarations before delivery', async t => {
  const make = await prepare(t, 'multiple');
  for (const [name, row, reason] of [
    ['duplicate script', [external, theme, external], 'duplicate'],
    ['duplicate stylesheet', [theme, other, theme], 'duplicate'],
    ['too many scripts including first-party', [external, other, 'https://assets.example.org/more.js'], 'inert'],
    ['too many stylesheets including first-party', [theme, print, 'https://assets.example.org/more.css'], 'inert'],
    ['same-site absolute URL', [external, start + 'print.css'], 'scope'],
    ['protected stylesheet', [external, 'https://assets.example.org/checkout.css'], 'scope'],
    ['noncanonical path', ['https://assets.example.org/../extra.js', theme], 'scope'],
    ['private address', ['https://127.0.0.1/extra.js', theme], 'scope'],
    ['unexpected query', [external + '?x=1', print], 'scope'],
    ['no starting refusal', [], 'missing'],
  ]) await t.test(name, async child => {
    const { visit, net } = await explore(child, make(child), mixedRefusals([row, [], []]));
    assert.equal(visit.status, 'interrupted');
    assert.equal(visit.refusal.stop, reason);
    assert.equal(visit.approve, undefined);
    assert.equal(visit.coverage, undefined);
    assert.deepEqual(net.requests, ['/']);
    assert.equal(net.traffic[0].document, undefined);
  });
});

test('multiple external refusals must be verified independently on every fresh ZIP replay', async t => {
  const make = await prepare(t, 'multiple');
  const app = make(t);
  const site = mixedRefusals();
  const { visit, net } = await explore(t, app, site);
  checkPages(visit, net, site);
  const saved = await app('approve', { token: visit.approve });
  const packet = structuredClone(app.handoff(saved.key));
  packet.coverage.blocked.pop();
  assert.throws(() => app.handoff(saved.key, packet), /handoff mismatch/);
  await rejectPlanChanges(t, app, saved, [
    plan => { delete plan.assetDigests[1].blocked; },
    plan => { plan.assetDigests[0].blocked.pop(); },
    plan => { plan.assetDigests[0].blocked.reverse(); },
    plan => { plan.assetDigests[2].blocked[0].digest = plan.assetDigests[0].blocked[2].digest; },
    plan => { plan.assetDigests[2].blocked[1] = plan.assetDigests[2].blocked[0]; },
    plan => { plan.coverage.blocked[0].page++; },
    plan => { plan.coverage.possibleEffects = []; },
    plan => { plan.coverage.notice = 'All files loaded.'; },
  ]);

  for (const [name, index, replacement] of [
    ['start stylesheet changed', 0, [external, print, other, theme]],
    ['same counts, new script host', 1, [print, other]],
    ['removed first refusal on arrival', 1, [external]],
    ['same files, different order on destination', 2, [theme, other]],
    ['removed stylesheet on destination', 2, [other]],
    ['new script on destination', 2, [other, theme, external]],
  ]) await t.test(name, async child => {
    const next = mixedRefusals(offsite.with(index, replacement), true);
    const { result, net } = await replay(child, app, saved, next);
    assert.equal(result.unassisted.outcome, 'indeterminate');
    assert.deepEqual(result.unassisted.confirmed, index === 2 ? ['step-1'] : []);
    assert.equal(result.refusal.stop, index === 0 ? 'review' : 'pageChanged');
    assert.equal(net.requests.at(-1), pages[index]);
    assert(!net.sent.includes(pages[index]));
    assert.equal(net.traffic.at(-1).external, undefined);
    assert.equal(result.refusal.byPage.length, index);
  });

  for (const channel of ['network', 'request', 'element']) {
    for (const [position, kind] of [[1, 'script'], [2, 'stylesheet']]) {
      await t.test('missing destination ' + kind + ' ' + channel, async child => {
        const { result, net } = await replay(child, app, saved, mixedRefusals(offsite, true),
          channel + ':3:' + position);
        assert.equal(result.refusal.stop, 'incomplete');
        assert.equal(result.unassisted.outcome, 'indeterminate');
        assert.deepEqual(result.unassisted.confirmed, ['step-1']);
        assert.equal(result.refusal.denied, 8);
        assert.equal(result.refusal.byPage.length, 2);
        assert.equal(result.firstParty.documents, 2);
        assert.equal(net.traffic[2].external.filter(item => item.failures === 1 && !item.responses).length, 2);
        assert.deepEqual(result.coverage, saved.coverage);
      });
    }
  }
  for (const [name, file] of [['script', script], ['stylesheet', style]]) {
    await t.test('changed first-party ' + name + ' on destination', async child => {
      const next = mixedRefusals(offsite, true);
      next.later = file;
      const { result, net } = await replay(child, app, saved, next);
      assert.equal(result.refusal.stop, 'assetChanged');
      assert.equal(result.unassisted.outcome, 'indeterminate');
      assert.deepEqual(result.unassisted.confirmed, ['step-1']);
      assert(!net.traffic[2].sent.includes(file));
    });
  }
});
