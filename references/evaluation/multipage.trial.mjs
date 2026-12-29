// #394. Use only the installed, public, static documentation. Never send
// these files, host paths or the loopback address to the replay package.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { lstatSync, readFileSync, realpathSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import test from 'node:test';
import { chromium } from '../ilts-04/node_modules/@playwright/test/index.mjs';
import { fingerprint } from './application-runtime.mjs';
import { observed, prepareZip } from './on-demand-lab.mjs';
import { resource } from './multipage-assets.mjs';
import { receipt } from './on-demand-guest.mjs';
import { measure } from './multipage-guest.mjs';
import { replay, review } from './multipage-host.mjs';

const build = process.env.A11YQUEST_BOOK_BUILD;
const options = { skip: !build, timeout: 90000 };
const start = { heading: 'Introduction', path: '/ch00-00-introduction.html' };
const middle = { heading: 'Getting Started', path: '/ch01-00-getting-started.html' };
const original = { heading: 'Installation', path: '/ch01-01-installation.html' };
const revised = { heading: 'Foreword', path: '/foreword.html' };
const navigation = 'Table of contents';
const brief = end => 'Go to Getting Started, find ' + end.heading + ' and open the article.';

async function server(end, run, change) {
  const root = realpathSync(build);
  const documents = new Set([start.path, middle.path, end.path]);
  const reads = [];
  const site = createServer((request, response) => {
    try {
      const { headers, url } = request;
      assert.equal(headers.host, site.address().address + ':' + site.address().port);
      assert(request.method === 'GET' && !headers.authorization && !headers['proxy-authorization'] &&
        !headers.cookie && !headers['content-length'] && !headers['transfer-encoding'] && reads.length < 96);
      const file = resource(url);
      if (file.type === 'document') assert(documents.has(url));
      const path = join(root, url);
      assert.equal(realpathSync(path), path);
      const stat = lstatSync(path);
      assert(stat.isFile() && stat.size <= 2 * 1024 ** 2);
      const body = readFileSync(path);
      reads.push({ ...file, pin: receipt(file.id, file.headers, body) });
      response.writeHead(200, file.headers);
      response.end(change?.(file, body) ?? body);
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

async function attempt(end, grant, change, inspect) {
  try {
    return await server(end, (origin, files) => observed(undefined, async () => {
      const result = await grant(Number(new URL(origin).port));
      const { receipts } = result.journey ?? result;
      assert.deepEqual(files.map(f => f.id).sort(), receipts.map(([id]) => id));
      assert.deepEqual(files.filter(f => f.type === 'document').map(f => f.path),
        [start.path, middle.path, end.path]);
      return { ...result, receipts };
    }, reads => {
      assert.equal(new Set(reads.map(r => r.url)).size, reads.length);
      assert(reads.every(r => r.headers.length === 1 && r.headers[0] === 'host'));
      inspect?.(reads.map(r => r.url));
    }, start.path), change);
  } finally { await assert.rejects(grant(), /Expired grant/); }
}

async function ordinary(end, { plan, receipts }) {
  return server(end, async (origin, reads) => {
    const browser = await chromium.launch({ args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'] });
    try {
      const page = await browser.newPage({ serviceWorkers: 'block', acceptDownloads: false,
        viewport: { width: 1280, height: 800 } });
      const evidence = await measure(page, origin, plan, route => route.continue(), async () => {});
      assert.deepEqual(reads.map(f => f.id).sort(), evidence.stages.flat().sort());
      assert.deepEqual([...new Map(reads.map(file => [file.id, file.pin]))].sort(), receipts);
      return evidence;
    } finally { await browser.close(); }
  });
}

// Compare every value. Keep exact dimensions and ring colors in the
// replay digest even when native browser defaults differ on the Mac.
function compare(t, guest, ordinary) {
  assert.deepEqual(guest.stages, ordinary.stages);
  const widths = [], rings = [];
  for (const [i, { width, ...view }] of guest.views.entries()) {
    const { width: reference, ...other } = ordinary.views[i];
    assert.deepEqual(view, other);
    assert.deepEqual(view.viewport, [1280, 800]);
    assert(view.styles && view.fonts.length && view.links);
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

async function exercise(t, end, input, parent) {
  const pages = [start, middle, end];
  const { journey, evidence } = await attempt(end, review(brief(end), pages, navigation, input, parent));
  t.diagnostic(JSON.stringify({ input, revision: !!parent, reads: journey.receipts.length,
    pages: evidence.stages.map(stage => stage.length), tabs: evidence.controls.map(c => c.tabs.length),
    views: evidence.views.map(v => [v.styles, v.fonts.length, v.links, v.level, v.images]) }));
  const zip = await prepareZip(t, journey);
  const fresh = await attempt(end, replay(journey, zip));
  assert.deepEqual(fresh, { receipts: journey.receipts, stages: journey.stages });
  const control = await ordinary(end, journey);
  compare(t, evidence, control);
  return { journey, zip };
}

for (const input of ['keyboard', 'click']) {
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
