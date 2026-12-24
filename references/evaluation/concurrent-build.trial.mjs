// #239. Opt in with a trusted local owner build. Never send requests to the site.
import assert from 'node:assert/strict';
import { hash } from 'node:crypto';
import { appendFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { chromium } from '../ilts-04/node_modules/@playwright/test/index.mjs';
import { start, simulateDocuments, transport } from '../playwright/document-transport.mjs';
import { extract, replayExtraction, replayResult } from '../playwright/zip.mjs';
import { declarations, digest, inventory, predict } from './deployed-assets.mjs';
import { nativeDelivery, trialGuest } from './guest-trial.mjs';

const output = process.env.A11YQUEST_CONCURRENT_BUILD;
const destination = '<h1>Blog</h1>';
const brief = 'Go to Blog using the header navigation';

// Keep the original checks and immediate cutoff. Include CSS in this copy
// of the native observer and retain it in ZIPs even without a direct import.
function concurrent(insert) {
  nativeDelivery(insert, { stylesheets: true });
  insert('script-initiator', "    if (type !== 'Document' && type !== 'Script') return;",
    "    if (!['Document', 'Script', 'Stylesheet'].includes(type)) return;", '');
  insert('script-initiator', "    if (!same(event) || !['Document', 'Script'].includes(event.type)) return;",
    "    if (!same(event) || !['Document', 'Script', 'Stylesheet'].includes(event.type)) return;", '');
  insert('script-initiator', '    if (!doc || !scriptId || !doc.requests.get(url)?.received ||',
    "    if (doc?.requests.get(url)?.type === 'Stylesheet') return;");
  insert('interactive', "/* dependency */      if (kind === 'document' || kind === 'script') initiators?.delivering(target.href, response.body);",
    '      initiators.delivering(target.href, response.body);', '');
  insert('interactive', '        record.sent = true;',
    '        session.emit("trial-delivery", event.resourceType, event.request.url);');
  for (const line of ['  const initiators = await observeScriptRequests(auditSession);',
    "  page.once('close', () => initiators?.clear());", '      initiators?.clear();']) {
    insert('interactive', '/* dependency */' + line, line, '');
  }
  insert('generate', '      if (dependencies) {\n        // A fresh observer', [
    '      if (!dependencies) {',
    "        guard = guard.replace('observeScriptRequests(auditSession)', 'observeScriptRequests(await context.newCDPSession(page))');",
    "        if (!recovery) guard = embed('script-initiator.mjs') + '\\n' + guard;",
    '      }',
  ].join('\n'));
  insert('interactive', "  await context.route('**/*', async route => {",
    "  process.emit('trial-assets', initiators.native.session, counts);");
}

async function fixture() {
  const build = inventory(output, { keepChunks: true });
  const browser = await chromium.launch();
  try {
    const parser = await browser.newPage({ offline: true, javaScriptEnabled: false,
      acceptDownloads: false, serviceWorkers: 'block' });
    await parser.context().route('**/*', route => route.abort());
    const markup = await declarations(parser, build.document);
    const { scripts, styles } = predict(build, markup);
    assert.equal(scripts.length, 7);
    assert.equal(styles.length, 1);
    const decoder = new TextDecoder('utf-8', { fatal: true });
    const original = decoder.decode(build.document);
    assert.ok(build.document.equals(Buffer.from(original)));
    const header = await parser.evaluate(html => {
      const template = document.createElement('template');
      template.innerHTML = html;
      return template.content.querySelector('header').outerHTML;
    }, original);
    const assets = {};
    for (const path of [...styles, ...scripts]) {
      const type = (path.endsWith('.js') ? 'text/javascript' : 'text/css') + '; charset=utf-8';
      const body = decoder.decode(build.chunks.get(path));
      assert.equal(digest(body), build.files.get(path));
      assets[path] = { body, headers: { 'content-type': type, 'content-disposition': 'inline' },
        fields: { 'content-type': [type], 'content-disposition': ['inline'] } };
    }
    const tags = [...styles.map(path => '<link rel="stylesheet" href="' + path + '">'),
      ...scripts.map(path => '<script async src="' + path + '"></script>')];
    const isolation = '<script>if(localStorage.length||sessionStorage.length||document.cookie)throw Error();' +
      'localStorage.seen="yes";sessionStorage.seen="yes";document.cookie="seen=yes";</script>';
    const page = list => '<!doctype html><head><meta charset="utf-8">' + isolation +
      list.join('') + '</head><body>' + header + '</body>';
    const thirdParty = markup.preloads.filter(path => new URL(path, start).origin !== new URL(start).origin);
    assert.equal(thirdParty.length, 1);
    const hints = original.match(/<link\b[^>]*>/g).filter(tag => tag.includes('href="' + thirdParty[0] + '"') &&
      tag.includes('rel="preload"') && tag.includes('as="script"'));
    assert.equal(hints.length, 1);
    const withoutHint = original.replace(hints[0], '');
    return { binding: build.binding, assets, original, hint: thirdParty[0], withoutHint,
      normal: page(tags), reversed: page(tags.toReversed()) };
  } finally { await browser.close(); }
}

// Install the observation anew in each process. Guard decisions do not
// depend on this listener. A missing or undecodable body fails the trial.
function instrument(net, options, hash) {
  const { paths, expected, order, destination, hint } = options;
  const active = new Map(), responses = new Map(), queued = [];
  process.once('trial-assets', (session, counts) => {
    counts.traffic = { requests: [], reads: [], releases: [], sent: [], reports: [], exact: [], peak: 0 };
    const traffic = counts.traffic;
    session.on('trial-delivery', (type, url) => {
      if (type !== 'Document') traffic.sent.push(paths.indexOf(new URL(url).pathname));
    });
    net.onRequest = () => {
      if (net.requests.at(-1) === '/blog') net.body = destination;
    };
    net.schedule = (path, send) => {
      if (path === '/') return send();
      if (path === '/blog') {
        traffic.destination = true;
        return send();
      }
      const index = paths.indexOf(path);
      traffic.reads.push(index);
      if (index < 0) return;
      const release = () => {
        traffic.releases.push(index);
        send();
      };
      if (order === 'natural') return release();
      // Hold only the host's synthetic replies. Do not manufacture or
      // reorder browser events, extend the deadline or release a fallback.
      queued.push(release);
      if (queued.length === paths.length) for (const release of queued.reverse()) release();
    };
    session.on('Network.requestWillBeSent', event => {
      if (!['Script', 'Stylesheet'].includes(event.type)) return;
      const url = new URL(event.request.url);
      const index = url.origin === options.origin && !url.search && !url.hash ? paths.indexOf(url.pathname) : -1;
      if (url.href === hint) traffic.hint = event.initiator.type;
      active.set(event.requestId, { index, url: url.href, type: event.type });
      traffic.peak = Math.max(traffic.peak, active.size);
      traffic.requests.push(index);
    });
    session.on('Network.responseReceived', ({ requestId, type, response }) => {
      const entry = active.get(requestId);
      if (!entry) return;
      active.delete(requestId);
      const { index, url } = entry;
      if (index < 0 || response.url !== url || response.status !== 200 ||
          type !== entry.type || type !== (index === 0 ? 'Stylesheet' : 'Script')) {
        traffic.reports.push(-1);
        return;
      }
      traffic.reports.push(index);
      responses.set(requestId, index);
    });
    session.on('Network.loadingFinished', ({ requestId }) => {
      if (!responses.has(requestId)) return;
      const index = responses.get(requestId);
      session.send('Network.getResponseBody', { requestId }).then(({ body, base64Encoded }) => {
        const bytes = Buffer.from(body, base64Encoded ? 'base64' : 'utf8');
        traffic.exact.push(hash('sha256', bytes) === expected[index] ? index : -1);
      }).catch(() => traffic.exact.push(-1));
    });
  });
}

function report(t, label, r) {
  t.diagnostic(label + ' ' + JSON.stringify({ outcome: r.status ?? r.unassisted.outcome,
    boundary: r.boundary, resource: r.resource, stop: r.idStop, pauses: r.idPauses,
    confirmed: r.idResponses, total: r.requests, ...r.traffic, scripts: r.inlineScripts,
    css: r.inlineStyles, ms: r.browserMs ?? r.elapsedMs }));
}

function verified(r, order) {
  assert.equal(r.requests, 10);
  assert.equal(r.blockedRequests, 0);
  assert.equal(r.idPauses, 10);
  assert.equal(r.idResponses, 10);
  assert.equal(r.inlineScripts, 7);
  assert.equal(r.inlineStyles, 1);
  const { requests, reads, releases, sent, reports, exact, peak, destination } = r.traffic;
  assert.equal(destination, true);
  for (const observed of [requests, reads, sent, reports, exact]) {
    assert.deepEqual(observed.toSorted(), [0, 1, 2, 3, 4, 5, 6, 7]);
  }
  assert.deepEqual(releases, order === 'natural' ? reads : reads.toReversed());
  assert.ok(peak > 1);
  if (order === 'reverse') assert.equal(peak, 8);
}

async function replay(t, app, saved, site, options, label, { html = site.reversed, files = site.assets } = {}) {
  const { cwd, contents } = await extract(t, app, await app('export', saved));
  assert.equal(contents.includes(site.hint), false);
  for (const { body } of Object.values(site.assets)) assert.equal(contents.includes(body), false);
  assert.equal(inventory(output).binding, site.binding);
  simulateDocuments(cwd, html, options.destination, false, {}, files);
  appendFileSync(join(cwd, 'playwright.config.mjs'), '\nimport { hash } from "node:crypto";\n(' +
    instrument.toString() + ')(state, ' + JSON.stringify(options) + ', hash);\n');
  let result;
  try { result = await replayExtraction(cwd); }
  catch (error) {
    if (error.code !== 1 || !/^indeterminate /.test(error.stdout)) throw error;
    result = replayResult(cwd);
  }
  report(t, label, result);
  return result;
}

function refused(run, boundary) {
  assert.equal(run.unassisted.outcome, 'indeterminate');
  assert.deepEqual(run.unassisted.confirmed, []);
  assert.equal(run.startingState, 'unverified');
  assert.equal(run.blockedRequests, 1);
  assert.equal(run.boundary, boundary);
  assert.equal(run.traffic.destination, undefined);
}

test('concurrent scripts and CSS in an offline owner build', { skip: !output, timeout: 120000 }, async t => {
  const site = await fixture();
  const paths = Object.keys(site.assets);
  const expected = paths.map(p => digest(site.assets[p].body));
  const options = { paths, expected, order: 'natural', destination, origin: new URL(start).origin };
  const create = await trialGuest(t, concurrent);
  const net = transport(t.mock);

  async function explore(t, app, label, order) {
    assert.equal(inventory(output).binding, site.binding);
    Object.assign(net, { body: site[label], scripts: site.assets });
    const preview = await app('explorepreview', { url: start, brief });
    instrument(net, { ...options, order, hint: site.hint }, hash);
    const before = net.connections.length;
    const visit = await app('exploreallow', { token: preview.token });
    report(t, label, visit);
    assert.ok(net.connections.slice(before).every(request => request.servername === new URL(start).hostname));
    await assert.rejects(app('exploreallow', { token: preview.token }));
    return visit;
  }

  const series = process.env.A11YQUEST_CONCURRENT_SERIES === '1';
  for (const label of series ? [] : ['original', 'withoutHint']) {
    await t.test(label, async t => {
      const visit = await explore(t, create(t), label, 'natural');
      assert.equal(visit.status, 'interrupted');
      assert.equal(visit.approve, undefined);
      assert.deepEqual(visit.confirmed, []);
      assert.equal(visit.boundary, 'origin');
      assert.equal(visit.resource, 'script');
      assert.equal(visit.traffic.hint, label === 'original' ? 'parser' : 'script');
      assert.equal(visit.traffic.destination, undefined);
      assert.ok(!visit.traffic.reads.includes(-1));
    });
  }

  for (let i = 0; i < (series ? 10 : 2); i++) {
    const label = i % 2 ? 'reversed' : 'normal';
    await t.test(label + ' ' + (i + 1), async t => {
      const app = create(t);
      const order = label === 'normal' ? 'natural' : 'reverse';
      const visit = await explore(t, app, label, order);
      assert.equal(visit.status, 'complete');
      verified(visit, order);
      assert.equal(visit.confirmed.length, 1);
      const saved = await app('approve', { token: visit.approve });
      const other = order === 'natural' ? 'reverse' : 'natural';
      const run = await replay(t, app, saved, site, { ...options, order: other }, 'opposite ZIP',
        { html: label === 'normal' ? site.reversed : site.normal });
      assert.equal(run.unassisted.outcome, 'completed');
      assert.equal(run.unassisted.confirmed.length, 1);
      verified(run, other);
      assert.notDeepEqual(run.traffic.requests, visit.traffic.requests);
      if (series || label !== 'normal') return;

      // Vary one factor at a time against the very same saved plan.
      for (const [name, html, schedule] of [
        ['same markup, reverse replies', site.normal, 'reverse'],
        ['reversed markup, immediate replies', site.reversed, 'natural'],
      ]) {
        await t.test(name, async t => {
          const single = await replay(t, app, saved, site, { ...options, order: schedule }, name, { html });
          assert.equal(single.unassisted.outcome, 'completed');
          assert.equal(single.unassisted.confirmed.length, 1);
          verified(single, schedule);
          assert.deepEqual(single.traffic.requests, schedule === 'reverse' ? visit.traffic.requests : run.traffic.requests);
        });
      }

      for (const [index, boundary] of [[0, 'styleChanged'], [1, 'scriptChanged']]) {
        await t.test(boundary, async t => {
          const files = structuredClone(site.assets);
          files[paths[index]].body += ' ';
          const altered = await replay(t, app, saved, site, { ...options, order: 'reverse' }, boundary, { files });
          refused(altered, boundary);
          assert.equal(altered.traffic.reads.length, 8);
          assert.equal(altered.traffic.sent.includes(index), false);
          assert.equal(altered.traffic.reports.includes(index), false);
        });
      }
      await t.test('swapped scripts', async t => {
        const files = structuredClone(site.assets);
        [files[paths[2]], files[paths[3]]] = [files[paths[3]], files[paths[2]]];
        const swapped = await replay(t, app, saved, site, { ...options, order: 'reverse' }, 'swapped', { files });
        refused(swapped, 'scriptChanged');
        assert.ok(swapped.traffic.sent.every(index => index !== 2 && index !== 3));
      });
      for (const [index, boundary] of [[0, 'styleChanged'], [1, 'scriptChanged']]) {
        await t.test(index === 0 ? 'unapproved stylesheet' : 'unapproved script', async t => {
          const html = site.reversed.replace(paths[index], index === 0 ? '/extra.css' : '/extra.js');
          const unknown = await replay(t, app, saved, site, options, 'unapproved', { html });
          refused(unknown, boundary);
          assert.ok(unknown.traffic.requests.includes(-1));
          assert.ok(!unknown.traffic.reads.includes(-1));
        });
      }
      const wrong = await replay(t, app, saved, site, { ...options, destination: '<h1>Elsewhere</h1>' }, 'arrival');
      verified(wrong, 'natural');
      assert.equal(wrong.unassisted.outcome, 'indeterminate');
      assert.equal(wrong.unassisted.reason, 'outcome');
      assert.deepEqual(wrong.unassisted.confirmed, []);
    });
  }
});
