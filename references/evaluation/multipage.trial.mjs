// #394 through #404. Only installed public documentation and a local
// journal fixture. Neither site nor its host address enters the ZIP.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { lstatSync, readFileSync, realpathSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { checkEdition } from './article-reference.mjs';
import test from 'node:test';
import { chromium } from '../ilts-04/node_modules/@playwright/test/index.mjs';
import { fingerprint } from './application-runtime.mjs';
import { observed, prepareZip } from './on-demand-lab.mjs';
import { resource, selectorFile } from './multipage-assets.mjs';
import { providerFile } from './article-dependencies.mjs';
import { receipt } from './on-demand-guest.mjs';
import { measure } from './multipage-guest.mjs';
import { virtual } from './comparison-browser.mjs';
import { discover, replay, review } from './multipage-host.mjs';
import { edition, index as section, trails, walks, external, selectors, layout, catalog, selectedEdition }
  from './article-edition.fixture.mjs';
import { forest, guides, home, island, journal, journalFont } from './multipage-areas.fixture.mjs';

const build = process.env.A11YQUEST_BOOK_BUILD;
const options = { skip: !build, timeout: 90000 };
const start = { heading: 'Introduction', path: '/ch00-00-introduction.html' };
const middle = { heading: 'Getting Started', path: '/ch01-00-getting-started.html' };
const original = { heading: 'Installation', path: '/ch01-01-installation.html' };
const revised = { heading: 'Foreword', path: '/foreword.html' };
const navigation = 'Table of contents';
const brief = end => 'Go to Getting Started, find ' + end.heading + ' and open the article.';

async function server(run, change, fixture, provider, catalog) {
  const root = realpathSync(build);
  // Static public corpus, independent of which journey is requested.
  const documents = new Set([start.path, middle.path, original.path, revised.path]);
  function read(file) {
    if (fixture && file.type !== 'font') {
      assert(fixture.has(file.path));
      return Buffer.from(fixture.get(file.path));
    }
    if (file.type === 'document') assert(documents.has(file.path));
    const path = join(root, file.path);
    assert.equal(realpathSync(path), path);
    const stat = lstatSync(path);
    assert(stat.isFile() && stat.size <= 2 * 1024 ** 2);
    return readFileSync(path);
  }
  const reads = [];
  const site = createServer((request, response) => {
    try {
      const { headers, url } = request;
      assert.equal(headers.host, site.address().address + ':' + site.address().port);
      assert(request.method === 'GET' && !headers.authorization && !headers['proxy-authorization'] &&
        !headers.cookie && !headers['content-length'] && !headers['transfer-encoding'] && reads.length < 96);
      // Use the fixture's own document inventory, independent of the guest's observed links.
      const address = (provider ?? '') + url;
      const entry = catalog?.find(([path]) => path === address);
      const file = entry ? selectorFile(...entry, virtual) : provider ? providerFile(address, virtual) :
        resource(url, fixture?.get(url)?.startsWith('<!doctype html>') ? 'document' : undefined, fixture?.has(url));
      const body = read(file);
      reads.push({ ...file, pin: receipt(file.id, file.headers, body) });
      const replacement = change?.(file, body, response);
      if (!response.headersSent) response.writeHead(200, file.headers);
      response.end(replacement ?? body);
    } catch { response.destroy(); }
  });
  site.listen(0, '127.0.0.1');
  await once(site, 'listening');
  try {
    return await run('http://' + site.address().address + ':' + site.address().port, reads);
  } finally {
    const closed = once(site, 'close');
    site.close();
    site.closeAllConnections();
    await closed;
  }
}

async function attempt(end, grant, change, inspect, route = [start.path, middle.path, end.path], fixture) {
  try {
    return await server((origin, files) => observed(undefined, async () => {
      const result = await grant(Number(new URL(origin).port));
      const { receipts } = result.journey ?? result;
      assert.deepEqual(files.map(f => f.id).sort(), receipts.map(([id]) => id));
      assert.deepEqual(files.filter(f => f.type === 'document').map(f => f.path), route);
      return { ...result, receipts };
    }, reads => {
      assert.equal(new Set(reads.map(r => r.url)).size, reads.length);
      assert(reads.every(r => r.headers.length === 1 && r.headers[0] === 'host'));
      inspect?.(reads.map(r => r.url));
    }, route[0]), change, fixture);
  } finally { await assert.rejects(grant(), /Expired grant/); }
}

async function ordinary({ plan, receipts }, fixture) {
  return server(async (origin, reads) => {
    const browser = await chromium.launch({ args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'] });
    try {
      const page = await browser.newPage({ serviceWorkers: 'block', acceptDownloads: false,
        viewport: { width: 1280, height: 800 } });
      const evidence = await measure(page, origin, plan, route => route.continue(), async () => {});
      assert.deepEqual(reads.map(f => f.id).sort(), evidence.stages.flat().sort());
      assert.deepEqual([...new Map(reads.map(file => [file.id, file.pin]))].sort(), receipts);
      return evidence;
    } finally { await browser.close(); }
  }, undefined, fixture);
}

// Compare every value. Keep exact dimensions and ring colors in the
// replay digest even when native browser defaults differ on the Mac.
function compare(t, guest, ordinary) {
  assert.deepEqual(guest.stages, ordinary.stages);
  assert.deepEqual(guest.destinations, ordinary.destinations);
  const widths = [], rings = [];
  for (const [i, { width, ...view }] of guest.views.entries()) {
    const { width: reference, ...other } = ordinary.views[i];
    assert.deepEqual(view, other);
    assert.deepEqual(view.viewport, [1280, 800]);
    assert(view.styles && view.fonts.length);
    if (width !== reference) {
      assert(view.scrollable && [width, reference].every(w => w === 1265 || w === 1280));
      widths.push([i, width, reference]);
    }
  }
  for (const [i, { outline, ...control }] of guest.controls.entries()) {
    const { outline: other, ...reference } = ordinary.controls[i];
    assert.deepEqual(control, reference);
    assert.deepEqual(outline.slice(0, 2), other.slice(0, 2));
    if (control.focus) assert.deepEqual(outline.slice(0, 2), ['auto', '1px']);
    if (outline[2] !== other[2]) {
      assert(control.focus && outline[0] === 'auto');
      rings.push([i, outline[2], other[2]]);
    }
  }
  t.diagnostic(JSON.stringify({ widths, rings }));
}

const discoverGrant = (end, input, parent) => discover(virtual + start.path, brief(end), input, parent);

async function exercise(t, end, input, parent, find = false) {
  const permission = find ? discoverGrant(end, input, parent) :
    review(brief(end), [start, middle, end], navigation, input, parent);
  const { journey, evidence } = await attempt(end, permission);
  if (find) {
    assert.deepEqual(journey.plan, { start: start.path, names: [middle.heading, end.heading], input,
      ...(parent && { parent: fingerprint(parent), retain: fingerprint(parent.destinations[0]) }) });
    assert.deepEqual(journey.destinations, evidence.destinations);
    assert.deepEqual(journey.destinations.map(link => [link.from, link.path, link.navigation]), [
      [start.path, middle.path, navigation], [middle.path, end.path, navigation],
    ]);
  }
  t.diagnostic(JSON.stringify({ input, revision: !!parent, reads: journey.receipts.length,
    pages: evidence.stages.map(stage => stage.length), tabs: evidence.controls.map(c => c.tabs.length),
    views: evidence.views.map(v => [v.styles, v.fonts.length, v.links, v.level, v.images]) }));
  const zip = await prepareZip(t, journey);
  const fresh = await attempt(end, replay(journey, zip));
  assert.deepEqual(fresh, { receipts: journey.receipts, stages: journey.stages,
    ...(find && { destinations: journey.destinations }) });
  const control = await ordinary(journey);
  compare(t, evidence, control);
  return { journey, zip };
}

for (const input of ['keyboard', 'click']) {
  test('discover both destinations on exploration, revision and fresh ZIP by ' + input, options, async t => {
    const first = await exercise(t, original, input, undefined, true);
    const digest = fingerprint(first.journey);
    const second = await exercise(t, revised, input, first.journey, true);
    assert.equal(digest, fingerprint(first.journey));
    assert.deepEqual(second.journey.destinations[0], first.journey.destinations[0]);
    assert.throws(() => replay(second.journey, first.zip), /Unknown review/);
    assert.throws(() => replay(structuredClone(first.journey), first.zip), /Unknown review/);
  });

  test('two full document navigations, revision, fresh ZIP and ordinary Chromium by ' + input, options, async t => {
    const first = await exercise(t, original, input);
    const digest = fingerprint(first.journey);
    const second = await exercise(t, revised, input, first.journey);
    assert.equal(second.journey.plan.parent, digest);
    assert.equal(fingerprint(first.journey), digest);
    assert.throws(() => replay(second.journey, first.zip), /Unknown review/);
    assert.throws(() => replay(structuredClone(first.journey), first.zip), /Unknown review/);
  });
}


// Remove only the table-of-contents program or styling in the response
// sent by this disposable server. No installed file is changed.
const disabled = Buffer.from('/* disabled control */');
const isContents = file => file.type === 'script' && file.path.startsWith('/toc-');
const atStart = paths => assert.deepEqual(paths.filter(path => path.endsWith('.html')), [start.path]);
const grant = () => review(brief(original), [start, middle, original], navigation, 'keyboard');

test('refuse missing behavior, altered arrivals and unapproved traffic', options, async t => {
  await t.test('inert navigation script', async () => {
    await assert.rejects(attempt(original, grant(), file => isContents(file) ? disabled : undefined, atStart),
      /Contents missing|Unexpected pageerror/);
  });
  await t.test('inert stylesheets', async () => {
    await assert.rejects(attempt(original, grant(), file => file.type === 'stylesheet' ? disabled : undefined, atStart),
      /Styles or fonts missing/);
  });
  await t.test('wrong chapter at the expected address', async () => {
    await assert.rejects(attempt(original, grant(), file => {
      if (file.path === middle.path) return readFileSync(join(build, revised.path));
    }, paths => assert.deepEqual(paths.filter(path => path.endsWith('.html')), [start.path, middle.path])),
    /Missing chapter heading/);
  });
  for (const [name, code, reason] of [
    ['ambiguous chapter', `const a=document.querySelector('nav a[href="${middle.path.slice(1)}"]');` +
      "a.after(a.cloneNode(true))", /Ambiguous contents link/],
    ['script substitutes a click for Enter',
      "window.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();e.target.click()}},true)",
      /Request refused/],
    ['off-site read', "fetch('https://outside.invalid/extra.js').catch(() => {})", /Request refused/],
    ['write', "fetch('/example', {method:'POST'}).catch(() => {})", /Request refused/],
    ['undeclared script', "document.head.append(Object.assign(document.createElement('script'),{src:'/extra.js'}))",
      /Outside page policy/],
  ]) {
    await t.test(name, async () => {
      await assert.rejects(attempt(original, grant(), (file, body) => {
        if (file.path === start.path) return Buffer.concat([body, Buffer.from('<script>' + code + '</script>')]);
      }, paths => {
        atStart(paths);
        assert(!paths.includes('/extra.js') && !paths.includes('/example'));
      }), reason);
    });
  }
});

test('verified ZIP stops on stale responses, substituted bytes and wrong approval', options, async t => {
  const { journey } = await attempt(original, grant());
  const zip = await prepareZip(t, journey);
  await t.test('no host read for the wrong approval', async () => {
    await assert.rejects(attempt(original, replay(journey, zip, { key: 'wrong' }), undefined,
      reads => assert.deepEqual(reads, [])), /ZIP stopped/);
  });
  await t.test('host refuses a changed script before release', async () => {
    await assert.rejects(attempt(original, replay(journey, zip), (file, body) =>
      isContents(file) ? Buffer.concat([body, Buffer.from(' ')]) : undefined, atStart), /Response changed/);
  });
  await t.test('runner independently refuses changed bytes after host verification', async () => {
    let changed = false;
    await assert.rejects(attempt(original, replay(journey, zip, {
      alter(response, key) {
        if (key === resource(middle.path).id) {
          changed = true;
          response.data = Buffer.concat([Buffer.from(response.data, 'base64'), Buffer.from(' ')]).toString('base64');
        }
      },
    }), undefined, reads => assert.equal(reads.at(-1), middle.path)), /ZIP stopped/);
    assert(changed);
  });
});


// These controls change only in-memory responses. Count actual host
// request starts even when the test server would refuse an unknown path.
function changeAnchor(document, next, code) {
  const script = `<script>{const a = document.querySelector('nav a[href="${next.path.slice(1)}"]');${code}}</script>`;
  return (file, body) => file.path === document.path ? Buffer.concat([body, Buffer.from(script)]) : undefined;
}

test('discovery refuses unsafe, ambiguous or changing links before a new document read', options, async t => {
  for (const [name, code, reason] of [
    ['ambiguous', 'a.after(a.cloneNode(true))', /Ambiguous chapter/],
    ['external', "a.href = 'https://outside.invalid/chapter.html'", /Invalid chapter address/],
    ['sensitive', "a.href = '/checkout.html'", /Outside static policy/],
    ['new tab', "a.target = '_blank'", /Unverified chapter link/],
    ['misleading text', "a.setAttribute('aria-label', 'Getting Started'); a.textContent = 'Different'",
      /Unverified chapter link/],
    ['changed on focus', "a.onfocus = () => a.setAttribute('href', '/' + a.getAttribute('href'))",
      /Link changed before activation/],
    ['changed after input', "a.addEventListener('click', () => a.href = '/different.html')",
      /Unexpected navigation|Request refused/],
  ]) {
    await t.test(name, async () => {
      await assert.rejects(attempt(original, discoverGrant(original, 'keyboard'),
        changeAnchor(start, middle, code), atStart), reason);
    });
  }

  // The disconnected witness loads the verified second page directly.
  // Provide two well-formed addresses for the same name, differing only
  // between the two renders. Neither address may reach the host transport.
  await t.test('the independent render disagrees on the final link', async () => {
    const change = changeAnchor(middle, original, "if (!document.referrer) a.href = '/different.html'");
    await assert.rejects(attempt(original, discoverGrant(original, 'click'), change, paths => {
      assert.deepEqual(paths.filter(path => path.endsWith('.html')), [start.path, middle.path]);
    }), /Independent destination mismatch/);
  });
});

test('discovery retains the first destination on edits and independently checks the ZIP', options, async t => {
  const { journey } = await attempt(original, discoverGrant(original, 'keyboard'));
  const zip = await prepareZip(t, journey);
  const change = changeAnchor(start, middle, "a.href = '/different.html'");
  await t.test('the same first label cannot move on a revision', async () => {
    await assert.rejects(attempt(revised, discoverGrant(revised, 'keyboard', journey), change, atStart),
      /First link changed/);
  });
  await t.test('edited response withheld on replay', async () => {
    await assert.rejects(attempt(original, replay(journey, zip), change, atStart), /Response changed/);
  });
  await t.test('runner rejects an altered second page in transit', async () => {
    let changed = false;
    await assert.rejects(attempt(original, replay(journey, zip, {
      alter(response, key) {
        if (key === resource(middle.path).id) {
          changed = true;
          response.data = Buffer.from('<main>Changed</main>').toString('base64');
        }
      },
    }), undefined, reads => assert.equal(reads.at(-1), middle.path)), /ZIP stopped/);
    assert(changed);
  });
  journey.destinations[1].path = revised.path;
  assert.throws(() => replay(journey, zip), /Unknown review/);
});


// Use the same brief and the same set of approved test files. Swap the
// chapter locations only in the disposable server's responses.
test('discovery follows relocated chapters and replays the newly observed order', options, async t => {
  const route = [start.path, original.path, middle.path];
  function move(file, body) {
    if (file.type === 'document' && file.path !== start.path) {
      body = readFileSync(join(build, file.path === original.path ? middle.path : original.path));
    }
    if (file.type === 'document' || isContents(file)) {
      const [a, b] = [middle, original].map(page => page.path.slice(1));
      return Buffer.from(body.toString().replaceAll(a, 'displaced.html').replaceAll(b, a).replaceAll('displaced.html', b));
    }
  }
  const { journey } = await attempt(original, discoverGrant(original, 'keyboard'), move, undefined, route);
  assert.deepEqual(journey.destinations.map(link => link.path), route.slice(1));
  const zip = await prepareZip(t, journey);
  const fresh = await attempt(original, replay(journey, zip), move, undefined, route);
  assert.deepEqual(fresh.destinations, journey.destinations);
});

const scoped = end => 'Go to Guides using the header navigation, open ' + end.heading + ' in the main content.';
const unqualified = end => 'Go to Guides, find ' + end.heading + ' and open the article.';
const journalVisit = (fixture, end, grant, inspect) =>
  attempt(end, grant, undefined, inspect, [home.path, guides.path, end.path], fixture);

for (const input of ['keyboard', 'click']) {
  test('header to main, revision and fresh ZIP by ' + input, options, async t => {
    const site = journal({ duplicates: true });
    let parent;
    for (const end of [forest, island]) {
      const grant = discover(virtual + home.path, scoped(end), input, parent);
      const { journey, evidence } = await journalVisit(site, end, grant);
      assert.deepEqual(journey.plan.areas, ['header', 'main']);
      assert.deepEqual(journey.destinations.map(link => [link.area, link.navigation, link.path]),
        [['header', 'Primary', guides.path], ['main', null, end.path]]);
      assert.deepEqual(evidence.views.map(v => v.heading), [home.heading, guides.heading, end.heading]);
      assert.equal(evidence.views.at(-1).links, 0);
      assert.deepEqual(evidence.controls.map(c => c.tabs.length),
        input === 'keyboard' ? [1, end === forest ? 4 : 5] : [0, 0]);
      if (parent) {
        assert.equal(fingerprint(parent), journey.plan.parent);
        assert.deepEqual(parent.destinations[0], journey.destinations[0]);
      }
      const zip = await prepareZip(t, journey);
      const fresh = await journalVisit(site, end, replay(journey, zip));
      assert.deepEqual(fresh.destinations, journey.destinations);
      assert.deepEqual(fresh.receipts, journey.receipts);
      assert.deepEqual(fresh.stages, journey.stages);
      compare(t, evidence, await ordinary(journey, site));
      t.diagnostic(JSON.stringify({ input, revision: !!parent, reads: journey.receipts.length,
        pages: evidence.stages.map(stage => stage.length), tabs: evidence.controls.map(c => c.tabs.length) }));
      parent = journey;
    }
  });
}

for (const header of [false, true]) test('different areas with ' +
  (header ? 'only a header instruction' : 'unqualified links'), options, async t => {
  const site = journal();
  const text = header ? 'Go to Guides using the header navigation, find Forest trails and open the article.' : unqualified(forest);
  const grant = discover(virtual + home.path, text, 'keyboard');
  const { journey, evidence } = await journalVisit(site, forest, grant);
  assert.deepEqual(journey.plan.areas, header ? ['header', 'page'] : undefined);
  assert.deepEqual(journey.destinations.map(link => link.area), ['header', 'main']);
  const zip = await prepareZip(t, journey);
  const fresh = await journalVisit(site, forest, replay(journey, zip));
  assert.deepEqual(fresh.destinations, journey.destinations);
  compare(t, evidence, await ordinary(journey, site));
});

test('area checks stop before the next host read', options, async t => {
  const cases = [
    ['unqualified duplicate', { duplicates: true }, unqualified, 1, /Ambiguous chapter/],
    ['wrong first area', { first: "document.querySelector('main').append(a)" }, scoped, 1, /Missing link in requested area/],
    ['two header matches', { first: 'a.after(a.cloneNode(true))' }, scoped, 1, /Ambiguous chapter/],
    ['same name outside main only', { duplicates: true, second: 'a.remove()' }, scoped, 2, /Missing link in requested area/],
    ['two main matches', { second: 'a.after(a.cloneNode(true))' }, scoped, 2, /Ambiguous chapter/],
    ['nested navigation within main', { second: "a.parentNode.innerHTML = '<nav>' + a.outerHTML + '</nav>'" },
      scoped, 2, /Unverified chapter link/],
    ['changed landmark on focus', { first: "a.onfocus = () => a.parentNode.setAttribute('aria-label','Other')" },
      scoped, 1, /Link changed before activation/],
    ['independent render sees the same link in a different area', { second:
      "if (!document.referrer) document.querySelector('header nav').append(a)" },
      unqualified, 2, /Independent destination mismatch/],
    ['wrong final heading', { heading: 'Other guide' }, scoped, 3, /Missing chapter heading/],
  ];
  for (const [name, fixture, instructions, count, reason] of cases) {
    await t.test(name, async () => {
      const grant = discover(virtual + home.path, instructions(forest), 'keyboard');
      await assert.rejects(journalVisit(journal(fixture), forest, grant, paths => {
        assert.deepEqual(paths.filter(path => path.endsWith('.html')),
          [home.path, guides.path, forest.path].slice(0, count));
      }), reason);
    });
  }
});

test('area changes invalidate revision and ZIP authority', options, async t => {
  const site = journal();
  const grant = discover(virtual + home.path, scoped(forest), 'keyboard');
  const { journey } = await journalVisit(site, forest, grant);
  const zip = await prepareZip(t, journey);
  assert.throws(() => discover(virtual + home.path, unqualified(island), 'keyboard', journey),
    /Changed area instructions/);
  // Change only the listing page. No article read may follow.
  const moved = journal();
  moved.set(guides.path, moved.get(guides.path).replace('<ul></ul>', '').replace('</nav>', '<ul></ul></nav>'));
  await assert.rejects(journalVisit(moved, forest, replay(journey, zip), paths => {
    assert.deepEqual(paths.filter(path => path.endsWith('.html')), [home.path, guides.path]);
  }), /Response changed/);
  journey.destinations[1].area = 'header';
  assert.throws(() => replay(journey, zip), /Unknown review/);
});

test('different areas can be independently named navigation landmarks', options, async t => {
  const site = journal({
    first: "document.querySelector('header').replaceWith(a.parentNode)",
    second: "const topics = document.createElement('nav'); topics.setAttribute('aria-label', 'Topics');" +
      "document.body.append(topics); topics.append(list)",
  });
  const grant = discover(virtual + home.path, unqualified(island), 'click');
  const { journey, evidence } = await journalVisit(site, island, grant);
  assert.deepEqual(journey.destinations.map(link => [link.area, link.navigation]),
    [['navigation', 'Primary'], ['navigation', 'Topics']]);
  const zip = await prepareZip(t, journey);
  const fresh = await journalVisit(site, island, replay(journey, zip));
  assert.deepEqual(fresh.destinations, journey.destinations);
  compare(t, evidence, await ordinary(journey, site));
});


// The fixed-path control predates area discovery. Its one approved named
// index may be in a header and must still include each current document.
test('fixed-path named chapter index remains valid inside a header', options, async t => {
  const site = journal();
  const index = '<header><nav aria-label="Index">' + [home, guides, forest].map(page =>
    '<a href="' + page.path + '">' + page.heading + '</a>').join(' ') + '</nav></header>';
  for (const page of [home, guides, forest]) {
    site.set(page.path, site.get(page.path).replace(/<header>.*?<\/header>/, '').replace('<main>', index + '<main>'));
  }
  const grant = review(unqualified(forest), [home, guides, forest], 'Index', 'keyboard');
  const { journey, evidence } = await journalVisit(site, forest, grant);
  const zip = await prepareZip(t, journey);
  const fresh = await journalVisit(site, forest, replay(journey, zip));
  assert.deepEqual(fresh.receipts, journey.receipts);
  compare(t, evidence, await ordinary(journey, site));
});

// Serve both exact spellings directly. No index lookup or canonical redirect.
// A slash on the index makes its relative links resolve within the directory.
function articleRoutes(slash) {
  return {
    home: { ...home, path: '/' },
    guides: { ...guides, path: '/guides' + slash },
    forest: { ...forest, path: '/guides/forest-trails' + slash, href: slash ? 'forest-trails/' : '/guides/forest-trails' },
    island: { ...island, path: '/guides/island-walks' + slash, href: slash ? 'island-walks/' : 'guides/island-walks' },
  };
}

for (const slash of ['/', '']) {
  const routes = articleRoutes(slash);
  for (const input of ['keyboard', 'click']) {
    test('extensionless ' + routes.guides.path + ' to article, revision and fresh ZIP by ' + input, options, async t => {
      const site = journal({ duplicates: true, routes });
      let parent;
      for (const end of [routes.forest, routes.island]) {
        const paths = ['/', routes.guides.path, end.path];
        const run = grant => attempt(end, grant, undefined, undefined, paths, site);
        const { journey, evidence } = await run(discover(virtual + '/', scoped(end), input, parent));
        assert.deepEqual(journey.destinations.map(link => [link.from, link.area, link.raw, link.path]), [
          ['/', 'header', paths[1], paths[1]], [paths[1], 'main', end.href, end.path],
        ]);
        assert.deepEqual(evidence.views.map(view => view.heading), [home.heading, guides.heading, end.heading]);
        assert.deepEqual(evidence.controls.map(control => control.tabs.length),
          input === 'keyboard' ? [1, parent ? 5 : 4] : [0, 0]);
        assert.equal(journey.receipts.length, 6);
        if (parent) {
          assert.equal(journey.plan.parent, fingerprint(parent));
          assert.deepEqual(journey.destinations[0], parent.destinations[0]);
        }
        const zip = await prepareZip(t, journey);
        const fresh = await run(replay(journey, zip));
        assert.deepEqual(fresh, { receipts: journey.receipts, stages: journey.stages, destinations: journey.destinations });
        compare(t, evidence, await ordinary(journey, site));
        parent = journey;
      }
    });
  }
}

test('extensionless refusals keep host reads within the verified steps', options, async t => {
  const routes = articleRoutes('/');
  const paths = ['/', routes.guides.path, routes.forest.path];
  const request = parent => discover(virtual + '/', scoped(parent ? island : forest), 'keyboard', parent);
  // Count actual HTTP starts, including requests the fixture could not serve.
  const assets = new Set(['/journal.css', '/journal.js', journalFont]);
  const until = count => reads => assert.deepEqual(reads.filter(path => !assets.has(path)), paths.slice(0, count));
  for (const [name, changes, count, reason] of [
    ['protected action', { first: "a.href = '/checkout/'" }, 1, /Outside static policy/],
    ['unexpected script', { first: "document.head.append(Object.assign(document.createElement('script')," +
      "{src:'/guides/'}))" }, 1, /Request refused/],
    ['outside the section', { second: "a.href = '/other/story'" }, 2, /Outside chapter directory/],
    ['off site', { second: "a.href = 'https://outside.invalid/story/'" }, 2, /Invalid chapter address/],
    ['different slash in the independent render', { second: "if (!document.referrer) a.href = 'forest-trails'" },
      2, /Independent destination mismatch/],
    ['same URL but different literal on focus', { second: "a.onfocus = () => a.href = '/guides/forest-trails/'" },
      2, /Link changed before activation/],
    ['different slash during activation', { second: "a.addEventListener('click', () => a.href = 'forest-trails')" },
      2, /Unexpected navigation|Request refused/],
    ['wrong heading on arrival', { heading: 'Another guide' }, 3, /Missing chapter heading/],
  ]) {
    await t.test(name, async () => {
      await assert.rejects(attempt(forest, request(), undefined, until(count), paths, journal({ routes, ...changes })), reason);
    });
  }

  const site = journal({ routes });
  const { journey } = await attempt(forest, request(), undefined, until(3), paths, site);
  const zip = await prepareZip(t, journey);
  await t.test('a changed section slash invalidates a revision and blocks ZIP replay', async () => {
    const changed = new Map(site);
    changed.set('/', site.get('/').replace('href="/guides/"', 'href="/guides"'));
    await assert.rejects(attempt(island, request(journey), undefined, until(1), paths, changed), /First link changed/);
    await assert.rejects(attempt(forest, replay(journey, zip), undefined, until(1), paths, changed), /Response changed/);
  });
  await t.test('ZIP independently checks the listing after host verification', async () => {
    let altered = false;
    const grant = replay(journey, zip, {
      alter(response, key) {
        if (key === resource(paths[1], 'document').id) {
          response.data = Buffer.from('<main>Changed</main>').toString('base64');
          altered = true;
        }
      },
    });
    await assert.rejects(attempt(forest, grant, undefined, until(2), paths, site), /ZIP stopped/);
    assert(altered);
  });
});

const articlePath = end => ['/', section, end.path];
const articleStart = reads => assert.deepEqual(reads, ['/']);

test('article benchmark separates the original declaration stops from active markup', options, async t => {
  const grant = () => discover(virtual + '/', scoped(trails), 'keyboard');
  for (const [name, config] of [['combined', {}], ['versions only', { outside: false }],
    ['external only', { versions: false }]]) {
    await t.test(name, async () => {
      await assert.rejects(attempt(trails, grant(), undefined, articleStart, articlePath(trails), edition(config)),
        /Invalid declaration/);
    });
  }
  const site = edition({ versions: false, outside: false });
  const { evidence } = await attempt(trails, grant(), undefined, undefined, articlePath(trails), site);
  assert.deepEqual(evidence.views.map(v => v.styles), [3, 3, 3]);
  t.diagnostic(JSON.stringify(evidence.controls.map(control => control.tabs.length)));
});

const limitedGrant = (end, input, parent) => discover(virtual + '/', scoped(end), input, parent, { limited: true });

for (const input of ['keyboard', 'click']) {
  test('article benchmark with active versions and external refusals by ' + input, options, async t => {
    const site = edition();
    let parent;
    for (const end of [trails, walks]) {
      const run = grant => attempt(end, grant, undefined, undefined, articlePath(end), site);
      const { journey, evidence } = await run(limitedGrant(end, input, parent));
      assert.equal(journey.coverage.level, 'limited');
      assert.deepEqual(journey.coverage, evidence.coverage);
      assert.deepEqual(journey.coverage.pages.map(row => row.map(f => f.kind)),
        Array(3).fill(['stylesheet', 'stylesheet', 'stylesheet', 'script']));
      assert.deepEqual(evidence.views.map(v => [v.linked, v.styles, v.scripts, v.refusals]), Array(3).fill([6, 3, 2, 4]));
      assert.equal(new Set(journey.coverage.pages.flat().map(block => block.id)).size, 12);
      t.diagnostic(JSON.stringify(evidence.views.map(v => [v.sheetObjects, v.styles, v.scripts, v.face[3]])));
      assert.deepEqual(evidence.controls.map(c => c.tabs.length), input === 'keyboard' ? [3, parent ? 7 : 6] : [0, 0]);
      assert.deepEqual(journey.stages.map(stage => stage.length), [7, 7, 7]);
      assert.equal(journey.receipts.length, 9);
      if (parent) assert.deepEqual(journey.destinations[0], parent.destinations[0]);
      const zip = await prepareZip(t, journey);
      const result = await run(replay(journey, zip));
      assert.deepEqual(result.coverage, journey.coverage);
      assert.deepEqual(result.destinations, journey.destinations);
      assert(readFileSync(join(zip.cwd, 'README.md'), 'utf8').includes(journey.coverage.notice));
      const record = readFileSync(join(zip.cwd, 'journey.json'), 'utf8');
      assert(external.every(url => !record.includes(url)) && !record.includes('?v='));
      const comparison = await checkEdition(build, end, input);
      assert.deepEqual(comparison.tabs, evidence.controls.map(c => c.tabs.length));
      assert.deepEqual(comparison.colors, evidence.views.map(view => view.face[3]));
      assert.deepEqual(comparison.paths, articlePath(end));
      parent = journey;
    }
  });
}

test('article benchmark can conceal visual and keyboard changes', options, async () => {
  const styled = await checkEdition(build, trails, 'keyboard', { css: 'h1 { color: #804020 }' });
  assert.deepEqual(styled.paths, articlePath(trails));
  assert.deepEqual(styled.colors, Array(3).fill('rgb(128, 64, 32)'));
  const hidden = await checkEdition(build, trails, 'click', { css: 'main li:first-child { display: none }' });
  assert.deepEqual(hidden, { paths: ['/', section], stop: 'hidden' });
  const effect = { script: 'addEventListener("load", () => {' +
    'const a = document.querySelector("main li a"); if (a) a.tabIndex = -1; })' };
  const keyboard = await checkEdition(build, trails, 'keyboard', effect);
  assert.deepEqual(keyboard, { paths: ['/', section], stop: 'unreachable' });
  const click = await checkEdition(build, trails, 'click', effect);
  assert.deepEqual(click.paths, articlePath(trails));
});

test('article benchmark refuses undeclared versions, missing evidence and changed replay', options, async t => {
  const site = edition();
  const run = (grant, change, inspect) => attempt(trails, grant, change, inspect, articlePath(trails), site);
  const firstOnly = paths => {
    assert.deepEqual(paths.filter(path => !path.includes('.')), ['/']);
    assert(paths.every(path => site.has(path) || path === journalFont));
  };
  for (const [name, from, to, reason] of [
    ['duplicated parameter', '?v=12', '?v=12&v=13', /Outside static policy/],
    ['sensitive parameter', '?v=12', '?session=12', /Outside static policy/],
    ['duplicate third-party declaration', external[1], external[0], /Ambiguous declaration/],
    ['credentialed external URL', external[3], 'https://user@static.example.org/stats.js', /could not be verified/],
  ]) {
    await t.test(name, async () => {
      const change = (file, body) => file.path === '/' ? Buffer.from(body.toString().replace(from, to)) : undefined;
      await assert.rejects(run(limitedGrant(trails, 'keyboard'), change, articleStart), reason);
    });
  }
  for (const [name, code, reason] of [
    ['unlisted version', "const el = document.createElement('script'); el.src = '/edition.js?v=13';" +
      'document.head.append(el)', /Outside page policy|Article evidence refused/],
    ['additional external read', "fetch('https://new.example.org/extra.js').catch(() => {})", /Request refused/],
    ['write', "fetch('/form',{method:'POST'}).catch(() => {})", /Request refused/],
    ['untrusted element error', "document.querySelector('link[rel=stylesheet]').dispatchEvent(new Event('error'))",
      /Article evidence refused/],
    ['removed blocked element', "document.querySelector('link[href^=https]').remove()", /Article evidence refused/],
    ['missing first-party behavior', "document.documentElement.classList.remove('navigation')", /Missing link/],
  ]) {
    await t.test(name, async () => {
      const change = (file, body) => file.path === '/' ?
        Buffer.from(body.toString().replace('</head>', '<script>{' + code + '}</script></head>')) : undefined;
      await assert.rejects(run(limitedGrant(trails, 'keyboard'), change, firstOnly), reason);
    });
  }

  const { journey } = await run(limitedGrant(trails, 'keyboard'));
  const zip = await prepareZip(t, journey);
  assert.throws(() => discover(virtual + '/', scoped(walks), 'keyboard', journey), /Changed coverage/);
  for (const [name, path, from, to] of [
    ['changed version', '/', '?v=12', '?v=13'],
    ['changed blocked address', section, external[2], 'https://static.example.org/layout.css'],
    ['changed first-party stylesheet', '/layout.css?v=12', '2em', '3em'],
    ['changed first-party script', '/edition.js?v=12', 'current', 'updated'],
  ]) {
    await t.test(name, async () => {
      const change = (file, body) => file.path === path ? Buffer.from(body.toString().replace(from, to)) : undefined;
      await assert.rejects(run(replay(journey, zip), change, reads => {
        assert(reads.includes(path) && !reads.includes(trails.path) && !reads.some(read => read.includes('v=13')));
      }), /Response changed/);
    });
  }
  await t.test('substituted refusal metadata after host verification', async () => {
    const grant = replay(journey, zip, {
      alter(response, key) {
        if (key === resource(section, 'document').id) response.dependencies.pop();
      },
    });
    await assert.rejects(run(grant, undefined, paths => assert.equal(paths.at(-1), section)), /ZIP stopped/);
  });
  journey.coverage.notice = '';
  assert.throws(() => replay(journey, zip), /Unknown review/);
});

// #404. The two untrusted providers have separate listeners. Neither the
// browser nor the replay receives any of these loopback addresses.
const theme = 'h1 { color: #804020 }';
const skip = 'addEventListener("focusin", e => { if (e.target.matches("body > a")) ' +
  'document.querySelector("header a").focus(); })';
const providerGrant = (end, input, parent) =>
  discover(virtual + '/', scoped(end), input, parent, { external });

async function supplied(grant, { css = theme, script = skip, change, inspect, site = edition(),
  urls: addresses = external, catalog } = {}) {
  const origins = new Map();
  for (const [i, url] of addresses.entries()) {
    const { origin, pathname, search } = new URL(url);
    if (!origins.has(origin)) origins.set(origin, new Map());
    origins.get(origin).set(pathname + search, ['/* type */', '/* grid */', css, script][i]);
  }
  const servers = new Map(), ports = new Map(), logs = [];
  const providers = origins.entries();
  async function listen() {
    const pair = providers.next().value;
    if (pair) {
      const [origin, files] = pair;
      return server((address, reads) => {
        const local = new URL(address);
        ports.set(origin, Number(local.port));
        servers.set(local.host, origin);
        logs.push(reads);
        return listen();
      }, change, files, origin, catalog);
    }
    return server((address, files) => {
      const local = new URL(address);
      servers.set(local.host, virtual);
      return observed(undefined, async () => {
        const result = await grant(Number(local.port), ports);
        const { receipts } = result.journey ?? result;
        const actual = [...files, ...logs.flat()].map(f => [f.id, f.pin]).sort();
        assert.deepEqual(actual, receipts);
        assert.equal(servers.size, 3);
        assert.deepEqual(logs.flat().map(f => f.origin + f.path).sort(), addresses.toSorted());
        return { ...result, receipts };
      }, reads => {
        const urls = reads.map(r => servers.get(r.port) + r.url);
        assert.equal(new Set(urls).size, urls.length);
        assert(reads.every(r => r.headers.length === 1 && r.headers[0] === 'host'));
        assert(urls.every(url => addresses.includes(url) || (url.startsWith(virtual + '/') &&
          (site.has(url.slice(virtual.length)) || url === virtual + journalFont))));
        inspect?.(urls);
      }, '/', servers);
    }, change, site, undefined, catalog);
  }
  try { return await listen(); }
  finally { await assert.rejects(grant(), /Expired grant/); }
}

for (const input of ['keyboard', 'click']) {
  test('provider delivery matches ordinary Chromium and a fresh ZIP by ' + input, options, async t => {
    let parent;
    for (const end of [trails, walks]) {
      const { journey, evidence } = await supplied(providerGrant(end, input, parent));
      assert.equal(journey.coverage.level, 'isolated');
      assert.deepEqual(journey.coverage, evidence.coverage);
      assert.equal(journey.receipts.length, 13);
      assert.deepEqual(journey.stages.map(stage => stage.length), [11, 11, 11]);
      assert.deepEqual(evidence.views.map(v => [v.styles, v.scripts, v.refusals]), Array(3).fill([6, 3, 0]));
      assert.deepEqual(evidence.views.map(v => v.face[3]), Array(3).fill('rgb(128, 64, 32)'));
      const comparison = await checkEdition(build, end, input, { css: theme, script: skip });
      assert.deepEqual(comparison.paths, articlePath(end));
      assert.deepEqual(comparison.tabs, evidence.controls.map(c => c.tabs.length));
      assert.deepEqual(comparison.tabs, input === 'keyboard' ? [2, parent ? 6 : 5] : [0, 0]);
      assert.deepEqual(comparison.colors, evidence.views.map(view => view.face[3]));
      if (parent) assert.deepEqual(journey.destinations[0], parent.destinations[0]);
      const zip = await prepareZip(t, journey);
      const record = readFileSync(join(zip.cwd, 'journey.json'), 'utf8');
      assert([...external, theme, skip, '?v=', '127.0.0.1'].every(value => !record.includes(value)));
      assert(readFileSync(join(zip.cwd, 'README.md'), 'utf8').includes(journey.coverage.notice));
      const fresh = await supplied(replay(journey, zip));
      for (const key of ['coverage', 'receipts', 'stages', 'destinations']) assert.deepEqual(fresh[key], journey[key]);
      parent = journey;
    }
  });
}

test('provider effects distinguish keyboard barriers from working clicks', options, async t => {
  // A focus trap at the search button does not mutate the observed DOM.
  const script = 'addEventListener("keydown", e => { if (e.key === "Tab" && ' +
    'location.pathname !== "/" && e.target.matches("form button")) e.preventDefault(); })';
  const stopAtListing = paths => {
    assert(paths.includes(virtual + section));
    assert(!paths.includes(virtual + trails.path));
  };
  const ordinary = await checkEdition(build, trails, 'keyboard', { script });
  assert.deepEqual(ordinary, { paths: ['/', section], stop: 'unreachable' });
  await assert.rejects(supplied(providerGrant(trails, 'keyboard'), { script, inspect: stopAtListing }),
    /Keyboard target missing/);
  const click = await checkEdition(build, trails, 'click', { script, css: theme });
  assert.deepEqual(click.paths, articlePath(trails));
  const { journey } = await supplied(providerGrant(trails, 'click'), { script });
  const zip = await prepareZip(t, journey);
  await supplied(replay(journey, zip), { script });
  const css = 'main li:first-child { display: none }';
  await assert.rejects(supplied(providerGrant(trails, 'click'), { css, inspect: stopAtListing }), /Missing link/);

  // Keep the original benchmark's late mutation distinct from the focus trap.
  const late = 'addEventListener("load", () => {const a = document.querySelector("main li a");' +
    ' if (a) a.tabIndex = -1; })';
  await assert.rejects(supplied(providerGrant(trails, 'keyboard'), { script: late, inspect: stopAtListing }),
    /Article evidence refused/);
});

test('provider boundaries reject other origins, responses and changes on replay', options, async t => {
  const initial = () => providerGrant(trails, 'keyboard');
  const first = urls => assert(!urls.includes(virtual + section));
  const rootOnly = urls => assert.deepEqual(urls, [virtual + '/']);
  const alternative = 'https://another.example.org/metrics.js';
  for (const [name, replacement] of [['other origin', alternative], ['other file', external[3].replace('metrics', 'news')],
    ['external query', external[3] + '?v=1'], ['duplicate', external[2]]]) {
    await t.test(name, async () => {
      const site = edition();
      site.set('/', site.get('/').replace(external[3], replacement));
      await assert.rejects(supplied(initial(), { site, inspect: rootOnly }),
        /Outside provider scope|could not be verified|Ambiguous declaration/);
    });
  }
  for (const [name, status, fields, why] of [
    ['redirect', 302, { location: external[1] }, /Response refused/],
    ['cookie', 200, { 'set-cookie': 'state=1' }, /Response refused/],
    ['wrong media', 200, { 'content-type': 'text/html' }, /deep-equal/],
    ['download', 200, { 'content-disposition': 'attachment' }, /Disposition refused/],
    ['oversize', 200, { 'content-length': 2097153 }, /Response limit/],
  ]) {
    await t.test(name, async () => {
      const change = (file, body, response) => {
        if (file.origin && file.type === 'script') response.writeHead(status, { ...file.headers, ...fields });
      };
      await assert.rejects(supplied(initial(), { change, inspect: first }), why);
    });
  }
  for (const [name, options] of [
    ['provider fetch', { script: 'fetch("https://static.example.org/other.js").catch(() => {})' }],
    ['write', { script: 'fetch("/form", {method: "POST"}).catch(() => {})' }],
    ['nested stylesheet', { css: '@import url("sibling.css");' }],
    ['navigation', { script: 'location.href = "/guides/"' }],
    ['added script', { script: 'const s=document.createElement("script"); s.src="https://static.example.org/b.js";' +
      ' document.head.append(s)' }],
  ]) {
    await t.test(name, async () => {
      await assert.rejects(supplied(initial(), { ...options, inspect: first }),
        /Request refused|Article evidence refused|Unexpected navigation/);
    });
  }

  const { journey } = await supplied(initial());
  const zip = await prepareZip(t, journey);
  assert.throws(() => discover(virtual + '/', scoped(walks), 'keyboard', journey,
    { external: [...external.slice(0, 3), alternative] }), /Changed provider scope/);
  assert.throws(() => discover(virtual + '/', scoped(walks), 'keyboard', journey), /Changed provider scope/);
  for (const [name, options] of [
    ['changed stylesheet', { css: theme + ' ' }],
    ['changed script', { script: skip + ' ' }],
  ]) {
    await t.test(name, async () => {
      await assert.rejects(supplied(replay(journey, zip), { ...options, inspect: first }), /Response changed/);
    });
  }
  await t.test('changed source on the second document', async () => {
    const site = edition();
    site.set(section, site.get(section).replace(external[3], alternative));
    await assert.rejects(supplied(replay(journey, zip), { site,
      inspect: urls => assert.equal(urls.at(-1), virtual + section) }), /Response changed/);
  });
  await t.test('altered bytes after broker verification', async () => {
    const target = providerFile(external[3], virtual);
    const grant = replay(journey, zip, { alter(response, key) {
      if (key === target.id) response.data = Buffer.from(skip + ' ').toString('base64');
    } });
    await assert.rejects(supplied(grant, { inspect: first }), /ZIP stopped/);
  });
  journey.plan.external.pop();
  assert.throws(() => replay(journey, zip), /Unknown review/);
});

const publication = () => ({ site: selectedEdition(), urls: selectors, catalog, css: theme, script: skip });
const typedGrant = (end, input, parent) => discover(virtual + '/', scoped(end), input, parent, { catalog });
test('typed article stays outside the original two provider policies', options, async () => {
  const { site } = publication();
  await assert.rejects(attempt(trails, limitedGrant(trails, 'keyboard'), undefined, articleStart,
    articlePath(trails), site), /could not be verified/);
  await assert.rejects(supplied(providerGrant(trails, 'keyboard'), { site,
    inspect: urls => assert.deepEqual(urls, [virtual + '/']) }), /could not be verified/);
});

async function compareArticles(t, input, grantFor, fixture) {
  let parent;
  for (const end of [trails, walks]) {
    const inspect = urls => {
      const listing = urls.indexOf(virtual + section);
      const initial = urls.indexOf(virtual + '/layout.css');
      const edition = urls.indexOf(virtual + fixture.catalog.at(-1)[0]);
      assert(initial > 0 && initial < listing && listing < edition && edition < urls.indexOf(virtual + end.path));
      assert.deepEqual(urls.filter(url => url.startsWith(virtual + '/') &&
        !url.slice(virtual.length).includes('.')), articlePath(end).map(path => virtual + path));
    };
    const run = grant => supplied(grant, { ...fixture, inspect });
    const { journey, evidence } = await run(grantFor(end, input, parent));
    if (journey.plan.fromHTML) {
      assert(!journey.plan.catalog);
      assert.equal(journey.plan.retainProviders, parent?.providerSet);
      assert.match(journey.providerSet, /^[a-f0-9]{64}$/);
      assert.equal(journey.providerSet, evidence.providerSet);
      if (parent) assert.equal(journey.providerSet, parent.providerSet);
    }
    assert.equal(journey.receipts.length, 14);
    assert.deepEqual(journey.stages.map(stage => stage.length), [11, 11, 11]);
    assert.deepEqual(evidence.views.map(v => [v.styles, v.scripts, v.refusals]), Array(3).fill([6, 3, 0]));
    const comparison = await checkEdition(build, end, input, fixture);
    assert.deepEqual(comparison.paths, articlePath(end));
    assert.deepEqual(comparison.tabs, evidence.controls.map(c => c.tabs.length));
    assert.deepEqual(comparison.tabs, input === 'keyboard' ? [2, parent ? 6 : 5] : [0, 0]);
    assert.deepEqual(comparison.colors, evidence.views.map(view => view.face[3]));
    assert.deepEqual(comparison.colors, Array(3).fill('rgb(128, 64, 32)'));
    if (parent) assert.deepEqual(journey.destinations[0], parent.destinations[0]);
    const zip = await prepareZip(t, journey);
    const record = readFileSync(join(zip.cwd, 'journey.json'), 'utf8');
    const privateValues = [...fixture.urls, ...fixture.urls.map(url => new URL(url).origin), 'edition=', 'theme=', '127.0.0.1'];
    assert(privateValues.every(value => !record.includes(value)));
    const fresh = await run(replay(journey, zip));
    assert.equal(fresh.providerSet, journey.providerSet);
    for (const key of ['coverage', 'receipts', 'stages', 'destinations']) assert.deepEqual(fresh[key], journey[key]);
    parent = journey;
  }
}

for (const input of ['keyboard', 'click']) {
  test('typed article preserves query bytes and input on fresh ZIP by ' + input, options,
    t => compareArticles(t, input, typedGrant, publication()));
}

test('typed article requires exact query, origin, type and independent receipts', options, async t => {
  const grant = () => typedGrant(trails, 'keyboard');
  const rootOnly = urls => assert.deepEqual(urls, [virtual + '/']);
  const noArticle = urls => assert(!urls.includes(virtual + trails.path));
  for (const [name, address, replacement] of [
    ['other origin', selectors[3], selectors[3].replace('static.', 'other.')],
    ['other version', selectors[3], selectors[3].replace('=12', '=13')],
    ['changed path', selectors[3], selectors[3].replace('/load', '/data')],
    ['changed theme', selectors[0], selectors[0].replace('=type', '=plain')],
    ['reordered', selectors[1], selectors[1].replace('theme=grid&edition=2', 'edition=2&theme=grid')],
    ['duplicated', selectors[3], selectors[3] + '&edition=12'],
    ['extra', selectors[0], selectors[0] + '&session=1'],
    ['removed', selectors[3], selectors[3].split('?')[0]],
  ]) {
    await t.test(name, async () => {
      const fixture = publication();
      fixture.site.set('/', fixture.site.get('/').replace(address, replacement));
      await assert.rejects(supplied(grant(), { ...fixture, inspect: rootOnly }),
        /Selector outside catalog|Unexpected provider selector|Protected selector|Missing selector/);
    });
  }
  await t.test('operator type differs from document', async () => {
    const different = catalog.slice();
    different[3] = [selectors[3], 'stylesheet'];
    const other = discover(virtual + '/', scoped(trails), 'keyboard', undefined, { catalog: different });
    await assert.rejects(supplied(other, { ...publication(), inspect: rootOnly }), /Selector outside catalog/);
  });
  await t.test('response differs from approved type', async () => {
    const change = (file, body, response) => {
      if (file.origin && file.type === 'script') response.writeHead(200, { ...file.headers, 'content-type': 'text/css' });
    };
    await assert.rejects(supplied(grant(), { ...publication(), change,
      inspect: urls => assert(!urls.includes(virtual + section)) }), /deep-equal/);
  });
  await t.test('other local edition', async () => {
    const fixture = publication();
    fixture.site.set(section, fixture.site.get(section).replace(layout, layout + '3'));
    await assert.rejects(supplied(grant(), { ...fixture, inspect: urls => {
      noArticle(urls);
      assert.equal(urls.at(-1), virtual + section);
    } }), /Selector outside catalog/);
  });
  const { journey } = await supplied(grant(), publication());
  const zip = await prepareZip(t, journey);
  assert.throws(() => discover(virtual + '/', scoped(walks), 'keyboard', journey,
    { catalog: catalog.slice(0, 4) }), /Changed selector scope/);
  for (const [name, address] of [['changed local bytes', layout], ['changed provider bytes', selectors[3]]]) {
    await t.test(name, async () => {
      const change = (file, body) => (file.origin ?? '') + file.path === address ?
        Buffer.concat([body, Buffer.from(' ')]) : undefined;
      await assert.rejects(supplied(replay(journey, zip), { ...publication(), change, inspect: noArticle }),
        /Response changed/);
    });
  }
  await t.test('substituted selector after verification', async () => {
    const altered = replay(journey, zip, { alter(response, key) {
      if (key === resource('/', 'document').id) response.dependencies.find(d => d.path === selectors[1]).path = selectors[0];
    } });
    await assert.rejects(supplied(altered, { ...publication(), inspect: rootOnly }), /ZIP stopped/);
  });
});

// #410. Only the servers and ordinary Chromium control have the fixture
// catalog. The guest uses the same provider permissions for both layouts.
const roles = [
  ['https://type.example.org', 'stylesheet'],
  ['https://static.example.org', 'stylesheet'],
  ['https://static.example.org', 'script'],
];
const htmlGrant = (end, input, parent) => discover(virtual + '/', scoped(end), input, parent, { roles });

function relocatedFiles() {
  const fixture = publication();
  const urls = ['https://type.example.org/styles/body?edition=7',
    'https://static.example.org/columns?theme=light&edition=9',
    'https://static.example.org/columns?theme=dark&edition=9',
    'https://static.example.org/scripts/start?edition=6.1'];
  const location = '/layout.css?edition=7.8';
  for (const path of ['/', section, trails.path, walks.path]) {
    let html = fixture.site.get(path);
    selectors.forEach((url, i) => { html = html.replace(url, urls[i]); });
    fixture.site.set(path, html.replace(layout, location));
  }
  fixture.site.set(location, fixture.site.get(layout));
  fixture.site.delete(layout);
  return { ...fixture, urls, catalog: catalog.map(([, type], i) => [urls[i] ?? location, type]) };
}

for (const input of ['keyboard', 'click']) {
  for (const [name, make] of [['initial', publication], ['relocated', relocatedFiles]]) {
    test('HTML discovery matches ordinary Chromium and fresh ZIP for ' + name + ' by ' + input, options,
      t => compareArticles(t, input, htmlGrant, make()));
  }
}

test('HTML discovery keeps host permissions and previously observed identities separate', options, async t => {
  const initial = () => htmlGrant(trails, 'keyboard');
  const rootOnly = urls => assert.deepEqual(urls, [virtual + '/']);
  const first = urls => assert(!urls.includes(virtual + section));
  const alternate = relocatedFiles();
  await assert.rejects(supplied(typedGrant(trails, 'keyboard'), { ...alternate, inspect: rootOnly }),
    /Selector outside catalog/);
  for (const [name, address, reason] of [
    ['unlisted origin', 'https://another.example.org/client/load?edition=12', /Unapproved provider roles/],
    ['stylesheet provider serving script', 'https://type.example.org/client/load?edition=12', /Unapproved provider roles/],
    ['protected path', 'https://static.example.org/checkout?edition=12', /Unexpected provider path/],
    ['sensitive query', selectors[3] + '&session=2', /Protected selector/],
    ['untyped endpoint', selectors[3].split('?')[0], /Missing selector/],
  ]) {
    await t.test(name, async () => {
      const fixture = publication();
      fixture.site.set('/', fixture.site.get('/').replace(selectors[3], address));
      await assert.rejects(supplied(initial(), { ...fixture, inspect: rootOnly }), reason);
    });
  }
  await t.test('changed address on a later page is refused before loading its assets', async () => {
    const fixture = publication();
    fixture.site.set(section, fixture.site.get(section).replace(selectors[3], alternate.urls[3]));
    await assert.rejects(supplied(initial(), { ...fixture,
      inspect: urls => assert.equal(urls.at(-1), virtual + section) }), /Changed provider set/);
  });
  await t.test('a script cannot add an eligible looking file', async () => {
    const script = 'const child=document.createElement("script"); ' +
      'child.src="https://static.example.org/other?edition=1";document.head.append(child)';
    await assert.rejects(supplied(initial(), { ...publication(), script, inspect: first }),
      /Request refused|Article evidence refused/);
  });
  await t.test('write attempt', async () => {
    await assert.rejects(supplied(initial(), { ...publication(), inspect: first,
      script: 'fetch("/form", {method: "POST"}).catch(() => {})' }), /Request refused/);
  });
  const { journey } = await supplied(initial(), publication());
  const zip = await prepareZip(t, journey);
  assert.throws(() => discover(virtual + '/', scoped(walks), 'keyboard', journey,
    { roles: roles.slice(1) }), /Changed provider scope/);
  assert.throws(() => typedGrant(walks, 'keyboard', journey), /Changed file policy/);
  await assert.rejects(supplied(htmlGrant(walks, 'keyboard', journey), { ...alternate, inspect: rootOnly }),
    /Changed provider set/);
  await assert.rejects(supplied(replay(journey, zip), { ...alternate, inspect: rootOnly }), /Response changed/);
  await assert.rejects(supplied(replay(journey, zip), { ...publication(), script: skip + ' ', inspect: first }),
    /Response changed/);
  const altered = replay(journey, zip, { alter(response, key) {
    if (key === resource('/', 'document').id) {
      response.dependencies.find(d => d.path === selectors[3]).path = alternate.urls[3];
    }
  } });
  await assert.rejects(supplied(altered, { ...publication(), inspect: rootOnly }), /ZIP stopped/);
});
