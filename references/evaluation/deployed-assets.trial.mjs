// #229. Opt-in measurement of a single operator-owned homepage. No author
// input, guessed endpoints, link activation, form actions or persisted traces.
import assert from 'node:assert/strict';
import test from 'node:test';
import { chromium } from '../ilts-04/node_modules/@playwright/test/index.mjs';
import { start, transport } from '../playwright/document-transport.mjs';
import { pitch } from '../../web/sites.mjs';
import { protectInteractive } from '../../skills/a11yquest-playwright/scripts/interactive.mjs';
import { restrictRequests } from '../../skills/a11yquest-playwright/scripts/network.mjs';
import { publicAddress } from '../../skills/a11yquest-playwright/scripts/public-guest.mjs';
import { declarations, digest, inventory, predict, replayRecord, score } from './deployed-assets.mjs';

const home = 'https://ilovethunderstorms.com/';
const { origin } = publicAddress(home);
assert.equal(pitch.url, home);
const { PATH, HOME, USERPROFILE, TMPDIR, TEMP, SystemRoot } = process.env;
const launch = { timeout: 30000, env: { PATH, HOME, USERPROFILE, TMPDIR, TEMP, SystemRoot } };
const context = { offline: true, acceptDownloads: false, serviceWorkers: 'block',
  storageState: { cookies: [], origins: [] } };

async function parse(bytes) {
  const browser = await chromium.launch(launch);
  try {
    const page = await browser.newPage({ ...context, javaScriptEnabled: false });
    await page.context().route('**/*', route => route.abort());
    return await declarations(page, bytes);
  } finally { await browser.close(); }
}

async function freeze() {
  const build = inventory(process.env.A11YQUEST_NEXT_OUTPUT);
  return { build, prediction: predict(build, await parse(build.document)) };
}

// Independently scoped prepared control. Narrow the normal prepared policy
// to one document and static GETs. No path comes from the local inventory.
async function prepared(page, counts) {
  await restrictRequests(page, origin, counts);
  let started = false, attempts = 0;
  await page.context().route('**/*', route => {
    const req = route.request();
    const kind = req.resourceType();
    if (++attempts <= 64 && req.method() === 'GET' && req.frame() === page.mainFrame() && !req.redirectedFrom()) {
      if (!started && kind === 'document' && req.url() === home) {
        started = true;
        return route.fallback();
      }
      const url = new URL(req.url());
      if (started && req.url() === origin + url.pathname &&
          /^\/_next\/static\/chunks\/[a-zA-Z0-9_-]+\.(js|css)$/.test(url.pathname) &&
          kind === (url.pathname.endsWith('.js') ? 'script' : 'stylesheet')) return route.fallback();
    }
    counts.blockedRequests++;
    const type = ['fetch', 'script', 'stylesheet', 'image', 'font', 'xhr'].includes(kind) ? kind : 'other';
    const refused = counts.refused ??= {};
    refused[type] = (refused[type] ?? 0) + 1;
    return route.abort('blockedbyclient');
  });
}

// Passive browser events. Preserve attempts even when a guard closes the
// guest before a response. Only hash a successfully read 200 response.
function listen(page, address) {
  const events = new Map();
  const reads = [];
  let document;
  page.on('request', request => {
    const kind = request.resourceType();
    if (['script', 'stylesheet'].includes(kind)) events.set(request, { kind, url: request.url() });
  });
  page.on('response', response => {
    const request = response.request();
    const row = events.get(request);
    if (row) row.status = response.status();
    if (response.status() !== 200) return;
    if (!row && !(request.resourceType() === 'document' && request.url() === address)) return;
    reads.push(response.body().then(body => {
      if (row) row.body = digest(body);
      else document = body;
    }).catch(() => {}));
  });
  return async () => {
    await Promise.all(reads);
    return { rows: [...events.values()], document };
  };
}

async function visit(mode) {
  const address = mode === 'fixture' ? start : home;
  const begun = performance.now();
  const counts = { blockedRequests: 0 };
  const signal = AbortSignal.timeout(30000);
  const browser = await chromium.launch(launch);
  try {
    const page = await browser.newPage(context);
    assert.equal(page.url(), 'about:blank');
    assert.deepEqual(await page.context().cookies(), []);
    const collect = listen(page, address);
    const guard = mode === 'prepared' ? await prepared(page, counts)
      : await protectInteractive(page, address, counts, signal, address);
    let verified = false;
    try {
      const response = await page.goto(guard ? await guard.begin() : address, { timeout: 15000 });
      if (guard) await guard.background.ready();
      guard?.confirm();
      assert.equal(response?.status(), 200);
      const entry = page.getByRole('button', { name: 'Pitch a storm story', exact: true });
      await entry.waitFor({ state: 'visible', timeout: 5000 });
      assert.equal(await entry.isEnabled({ timeout: 5000 }), true);
      assert.equal(page.url(), address);
      guard?.confirm();
      signal.throwIfAborted();
      verified = true;
    } catch (error) {
      // Only an actual public policy stop is an expected negative result.
      if (!guard || !counts.boundary) throw error;
    } finally { await page.context().close(); }
    return { ...await collect(), verified, counts, elapsedMs: Math.round(performance.now() - begun) };
  } finally { await browser.close(); }
}

test('parse the emitted HTML inertly and exclude legacy, inert and preload-only references', async () => {
  const html = '<script>throw Error()</script><script src="/active.js"></script>' +
    '<template><script src="/inactive.js"></script></template><script src="/legacy.js" nomodule></script>' +
    '<link rel="stylesheet" href="/active.css"><link rel="preload" as="script" href="/hint.js">';
  assert.deepEqual(await parse(Buffer.from(html)), {
    scripts: ['/active.js'], styles: ['/active.css'], preloads: ['/hint.js'],
  });
});

test('the prepared overlay only passes the one document and bounded static GETs to the original guard', async () => {
  const routes = [];
  const context = { routeWebSocket() {}, route: (_, handler) => routes.push(handler) };
  const page = { context: () => context, mainFrame: () => page };
  const counts = { blockedRequests: 0 };
  await prepared(page, counts);
  assert.equal(routes.length, 2);
  const check = (kind, url, method = 'GET') => routes.at(-1)({
    request: () => ({ resourceType: () => kind, url: () => url, method: () => method,
      frame: () => page, redirectedFrom: () => null }),
    fallback: () => true, abort: () => false,
  });
  const file = home + '_next/static/chunks/app.js';
  assert(!check('script', file));
  assert(check('document', home));
  assert(!check('document', home));
  assert(check('script', file));
  assert(!check('stylesheet', file));
  assert(!check('script', file, 'POST'));
  assert(!check('script', file + '?v=1'));
  assert(!check('script', file.replace(home, start)));
  assert(!check('fetch', file));
  assert.equal(counts.blockedRequests, 7);
});

test('isolated public observations include a withheld preload and exclude it from replay', async t => {
  const net = transport(t.mock);
  net.body = '<button>Pitch a storm story</button><script src="/entry.js"></script>';
  net.scripts = { '/entry.js': { body: 'void 0', headers: { 'content-type': 'text/javascript' } } };
  const first = await visit('fixture');
  assert.equal(first.rows[0].body, digest('void 0'));
  assert.deepEqual(replayRecord(await visit('fixture')), replayRecord(first));
  assert.deepEqual(net.requests, ['/', '/entry.js', '/', '/entry.js']);
  net.requests = [];
  net.body = '<link rel="preload" as="script" href="https://external.example.org/hint.js">';
  const stopped = await visit('fixture');
  assert.equal(stopped.counts.boundary, 'origin');
  assert.equal(stopped.rows.length, 1);
  assert.equal(stopped.rows[0].body, undefined);
  assert.throws(() => replayRecord(stopped));
  assert.deepEqual(net.requests, ['/']);
});

const authorized = process.env.A11YQUEST_OWNER_HOME === home;
test('freeze the owner build before any visits', { skip: !authorized && !process.env.A11YQUEST_NEXT_OUTPUT }, async t => {
  const { build, prediction } = await freeze();
  t.diagnostic(JSON.stringify({ files: build.files.size, roots: prediction.roots.length,
    scripts: prediction.scripts.length, styles: prediction.styles.length, preloads: prediction.preloads.length }));
  if (!authorized) return;
  for (const mode of ['public', 'prepared']) {
    await t.test(mode, async t => {
      let first;
      for (const phase of ['first', 'replay']) {
        const fresh = await freeze();
        assert.equal(fresh.prediction.binding, prediction.binding);
        const { rows, document, verified, counts, elapsedMs } = await visit(mode);
        const live = document && await parse(document);
        const report = { mode, phase, verified, counts, elapsedMs,
          document: document && { exact: document.equals(build.document), mentionsID: document.includes(build.id),
            scripts: live.scripts.length, styles: live.styles.length,
            sameDeclarations: JSON.stringify(live) === JSON.stringify({ scripts: prediction.scripts,
              styles: prediction.styles, preloads: prediction.preloads }),
            outsideDeclarations: rows.filter(row => !live[row.kind === 'script' ? 'scripts' : 'styles']
              .some(path => URL.parse(path, home)?.href === row.url)).length },
          external: rows.filter(row => new URL(row.url).origin !== origin).length,
          parameterized: rows.filter(row => new URL(row.url).search).length,
          differentName: rows.filter(row => row.body && [...build.files].some(([path, bytes]) =>
            bytes === row.body && row.url !== origin + path)).length,
          measured: rows.filter(row => row.body).length, ...score(build, prediction, rows, origin) };
        t.diagnostic(JSON.stringify(report));
        if (!verified && phase === 'first') return;
        const record = replayRecord({ rows, document, counts, verified });
        if (first) {
          t.diagnostic(JSON.stringify({ sameDocument: first.document === record.document,
            sameRequestsAndBodies: first.observation === record.observation }));
          assert.deepEqual(record, first);
        } else first = record;
      }
    });
  }
});
