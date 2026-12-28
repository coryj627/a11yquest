// #357. Synthetic publication, simulated DNS and TLS. No live visitor,
// app-specific exception, prior asset inventory or provider access.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { workspace } from '../../web/workspace.mjs';
import { start, transport, simulateDocuments } from '../playwright/document-transport.mjs';
import { extract, replayExtraction, replayResult, temporary } from '../playwright/zip.mjs';
import { trialGuest } from './guest-trial.mjs';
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

const prepare = t => trialGuest(t, (insert, edit) => configure(insert, edit, true));

function host(net) {
  const hostname = new URL(start).hostname;
  assert.deepEqual([...new Set(net.lookups)], [hostname + '.']);
  assert(net.connections.every(c => c.servername === hostname));
  assert(net.requests.every(path => [...pages, script, style].includes(path)));
}

async function explore(t, app, site, omit, ordinary = false) {
  const net = Object.assign(transport(t.mock), site);
  const preview = await app('explorepreview', { url: start, brief });
  assert.equal(preview.problem, undefined);
  assert.deepEqual(net.lookups, []);
  if (!ordinary) process.once('trial-withheld', probe => { probe.omit = omit; });
  const allow = () => app('exploreallow', { token: preview.token });
  const visit = await allow();
  await assert.rejects(allow());
  host(net);
  t.diagnostic(JSON.stringify({ visit: visit.status, at: visit.refusal?.stop ?? visit.boundary ?? visit.reason,
    steps: visit.confirmed.length, requests: net.requests.length, elapsed: visit.browserMs }));
  assert(!JSON.stringify(visit).includes(external));
  assert.deepEqual((await app('home')).saved, []);
  return { visit, net };
}

function verified(result, net) {
  assert.deepEqual(result.coverage, limitedCoverage(true));
  assert.deepEqual(result.firstParty, { documents: 3, parsed: 3, scriptLoads: 3, styleLoads: 3 });
  assert.deepEqual(result.refusal, { pages: 3, denied: 1, failed: 1, network: 1, errors: 1, clicks: 2, anchors: 2 });
  assert.deepEqual([result.requests, result.idPauses, result.idResponses], [9, 9, 9]);
  assert.equal(net.connections.length, 9);
  for (const [i, path] of pages.entries()) {
    assert.equal(net.requests[i * 3], path);
    assert.deepEqual(net.requests.slice(i * 3 + 1, i * 3 + 3).sort(), [style, script]);
  }
}

async function replay(t, app, saved, site, omit) {
  const preview = await app('export', saved);
  assert.deepEqual(preview.coverage, limitedCoverage(true));
  const { cwd, contents } = await extract(t, app, preview);
  for (const secret of [external, 'fresh-marker', js, css]) assert(!contents.includes(secret));
  const read = path => JSON.parse(readFileSync(join(cwd, path)));
  const { plan } = read('replay.json');
  assert.deepEqual(read('coverage.json').coverage, limitedCoverage(true));
  assert.equal(plan.assetDigests.length, 3);
  assert.equal(new Set(plan.assetDigests.map(pin => pin.document)).size, 3);
  const disclosure = JSON.stringify([saved, preview, app.handoff(saved.key)]);
  for (const pin of plan.assetDigests) {
    for (const digest of Object.values(pin)) assert(!disclosure.includes(digest));
  }
  simulateDocuments(cwd, site.body, site.article, false, site.styles, site.scripts, site.viewport);
  appendFileSync(join(cwd, 'playwright.config.mjs'), [
    '', "import { writeFileSync } from 'node:fs';",
    'const sent = [];',
    // Change the shared file only after navigation to exercise page binding.
    'let changed = false;',
    site.later ? 'state.onRequest = () => { if (state.requests.at(-1) === "/alpine") {' +
      (site.later === script ? 'state.scripts["/site.js"].body += " ";' : 'state.styles["/screen.css"] += " ";') +
      'changed = true; } };' : '',
    'process.once("trial-assets", session => session.on("trial-delivery", (_, url) => sent.push(new URL(url).pathname)));',
    'process.once("trial-withheld", probe => {',
    '  probe.omit = ' + JSON.stringify(omit) + ';',
    '  process.once("exit", () => writeFileSync("observed.json", JSON.stringify({',
    '    lookups: state.lookups, requests: state.requests, sent, changed,',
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
  host(net);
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
  assert.deepEqual(saved.coverage, limitedCoverage(true));
  const packet = app.handoff(saved.key);
  assert.throws(() => app.handoff(saved.key, { ...packet, coverage: limitedCoverage() }), /handoff mismatch/);
  assert.deepEqual(packet.coverage, limitedCoverage(true));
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
  const { cwd } = await extract(t, app, await app('export', saved));
  const path = join(cwd, 'replay.json');
  const original = JSON.parse(readFileSync(path));
  for (const change of [
    plan => { delete plan.assetDigests; },
    plan => { plan.assetDigests.pop(); },
    plan => { delete plan.assetDigests[1].script; },
    plan => { plan.assetDigests[2].stylesheet = '0'.repeat(64); },
    plan => { plan.coverage = limitedCoverage(); },
  ]) {
    const copy = structuredClone(original);
    change(copy.plan);
    writeFileSync(path, JSON.stringify(copy));
    assert.throws(() => execFileSync(process.execPath, ['replay.mjs', '--allow-once', 'browser'],
      { cwd, env: {}, stdio: 'pipe' }), /AssertionError/);
    assert(!existsSync(join(cwd, 'runs')));
  }
});

test('active page limitations precede approval and export by keyboard and Virtual', t =>
  reviewCoverage(t, publication(), brief, true));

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
  ['missing deferred script', site => { site.body = site.body.replace('<script defer src="/site.js"></script>', ''); }, 'inert'],
  ['extra stylesheet', site => { site.body = site.body.replace('</head>', '<link rel="stylesheet" href="/other.css"></head>'); }, 'inert'],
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
    ...missing,
    // Changing the homepage fails its reviewed digest before considering the new asset.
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
