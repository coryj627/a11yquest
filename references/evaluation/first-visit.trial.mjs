// #388. Run the candidate before consulting any deployment data. The site
// and controlled changes exist only in copies supplied by the test harness.
import assert from 'node:assert/strict';
import { appendFileSync, lstatSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { chromium } from '../ilts-04/node_modules/@playwright/test/index.mjs';
import { fingerprint } from './application-runtime.mjs';
import { copyBuild } from './comparison-host.mjs';
import { approve, deployment } from './on-demand-broker.mjs';
import { visit } from './on-demand-guest.mjs';
import { routerKey } from './public-requirements.mjs';
import { alternate, observed } from './on-demand-lab.mjs';
import { explore, run, verifyZip } from './first-visit-lab.mjs';
import { replay } from './untrusted-visit.mjs';

const build = process.env.A11YQUEST_COMPARISON_BUILD;
const options = { skip: !build, timeout: 90000 };

async function exercise(t, site, height, input) {
  const { journey, evidence, requests } = await explore(t, site, height, input);
  assert.equal(evidence.before.focusVisible, input === 'keyboard');
  assert(evidence.after.focus);
  assert.equal(evidence.after.focusVisible, input === 'keyboard');
  if (input === 'keyboard') {
    assert.deepEqual(evidence.tabs.map(tab => tab.name), ['Skip to main content', 'ILoveThunderStorms', 'Home', 'Blog']);
    assert.deepEqual(evidence.before.link.outline, evidence.after.link.outline);
  }
  const zip = await verifyZip(t, site, journey);
  t.diagnostic(JSON.stringify({ height, input, reads: journey.receipts.length }));
  return { journey, evidence, zip, requests };
}

for (const [height, input] of [[800, 'keyboard'], [800, 'click'], [600, 'keyboard'], [600, 'click']]) {
  test('untrusted exploration, fresh ZIP and reference at ' + height + ' by ' + input, options, async t => {
    const { journey } = await exercise(t, build, height, input);
    const owner = await deployment(build, height, 'router');
    const reference = await observed(undefined, () => approve(owner, input)(t, async (session, plan) =>
      fingerprint(await visit(chromium, plan, owner.scope, session))));
    assert.deepEqual(journey.receipts, reference.receipts);
    assert.deepEqual(journey.stages, reference.stages);
    assert.equal(journey.observation, reference.observation);
    assert.throws(() => approve(owner, input, journey));
  });
}

function modify(site, url, addition) {
  assert.match(url, /^\/_next\/static\/chunks\/[\w-]+\.(?:js|css)$/);
  const file = join(site, url.slice('/_next/'.length));
  assert(lstatSync(file).isFile());
  appendFileSync(file, '\n' + addition + '\n');
}

async function changed(t, site, original, target, inspect) {
  const released = [];
  let requests;
  const grant = replay(original.journey, original.zip, {
    alter(response, key) { released.push(key); },
  });
  await assert.rejects(observed(undefined, () => run(t, site, grant),
    reads => { requests = reads.map(read => read.url); }), /Response changed/);
  assert(!released.includes(target));
  inspect(requests);
}

// Observe storage in the executing application. If the original guest or
// the previous replay is reused, the next run must fail instead of passing.
const marker = String.raw`;(() => {
  const key = 'isolated-visit-marker';
  for (const area of [localStorage, sessionStorage]) {
    if (area.getItem(key) !== null) throw Error('Old state');
    area.setItem(key, 'seen');
    if (area.getItem(key) !== 'seen') throw Error('No storage');
  }
  document.addEventListener('focusin', event => {
    if (event.target.matches('header nav a[href="/blog"]')) {
      document.documentElement.dataset.theme = key;
    }
  });
})();`;

test('changed script is withheld on replay and measured on a separate first visit', options, async t => {
  const original = await exercise(t, build, 800, 'keyboard');
  const site = join(copyBuild(t, build), '.next');
  const path = original.requests.find(url => url.endsWith('.js'));
  const script = fingerprint({ source: '/', path, type: 'script' });
  modify(site, path, marker);
  await changed(t, site, original, script, requests => assert(requests.includes(path)));

  const replacement = await exercise(t, site, 800, 'keyboard');
  const prior = new Map(original.journey.receipts);
  const difference = replacement.journey.receipts.filter(([key, receipt]) => prior.get(key) !== receipt);
  assert.deepEqual(difference.map(([key]) => key), [script]);
  assert.equal(replacement.journey.receipts.length, prior.size);
  assert.notEqual(original.evidence.before.theme, 'isolated-visit-marker');
  assert.equal(replacement.evidence.before.theme, 'isolated-visit-marker');
  assert.notEqual(replacement.journey.observation, original.journey.observation);
  assert.throws(() => replay(replacement.journey, original.zip), /Unknown review/);
  await changed(t, build, replacement, script, requests => assert(requests.includes(path)));

  const css = original.requests.find(url => url.endsWith('.css'));
  const style = fingerprint({ source: '/', path: css, type: 'stylesheet' });
  const styled = join(copyBuild(t, build), '.next');
  modify(styled, css, '/* only the response fingerprint changes */');
  await changed(t, styled, original, style, requests => assert(requests.includes(css)));
});

function inline(t, code) {
  const site = join(copyBuild(t, build), '.next');
  const page = join(site, 'server/app/index.html');
  assert(lstatSync(page).isFile());
  const html = readFileSync(page, 'utf8');
  assert(html.includes('<head>'));
  writeFileSync(page, html.replace('<head>', () => '<head><script>' + code + '</script>'));
  return site;
}

test('a changed document or router page cannot introduce new work during replay', options, async t => {
  const original = await exercise(t, build, 600, 'click');
  const root = fingerprint({ source: '/', path: '/', type: 'document' });
  await changed(t, inline(t, 'void 0'), original, root, requests => assert.deepEqual(requests, ['/']));
  const target = routerKey('/', '/shop', '/shop/__PAGE__');
  await changed(t, alternate(t), original, target, requests => {
    assert.equal(requests.filter(path => path.startsWith('/shop?')).length, 2);
    assert(new Set(requests).isSubsetOf(new Set(original.requests)));
  });

  // Separate transit control. The host has verified its real receipt.
  // Even a header-only change must be caught by the extracted runner.
  let changedHeader = false;
  const grant = replay(original.journey, original.zip, {
    alter(response, key) {
      assert.equal(key, root);
      response.headers['cache-control'] = 'private, max-age=7';
      changedHeader = true;
    },
  });
  await assert.rejects(observed(1, () => run(t, build, grant)), /ZIP stopped/);
  assert(changedHeader);
});

test('disagreement at first contact stops before input or before recording completion', options, async t => {
  for (const late of [false, true]) {
    let arrived = false, changed = false;
    await assert.rejects(explore(t, build, 800, 'click', { wrap: channel => ({
      ...channel,
      arrive() { arrived = true; channel.arrive(); },
      async read(key) {
        const response = await channel.read(key);
        if (arrived === late && !changed && response.headers['content-type'].startsWith('text/x-component')) {
          response.headers['cache-control'] = 'private, max-age=7';
          changed = true;
        }
        return response;
      },
    }) }), /Delivery differs from recorded responses/);
    assert(changed);
    assert.equal(arrived, late);
  }
});

test('untrusted first-visit scripts cannot initiate out-of-scope work', options, async t => {
  for (const [name, code, reason] of [
    ['form write', "fetch('/blog', { method: 'POST', body: 'example' })", /Refused fetch/],
    ['external read', "fetch('https://outside.invalid/other')", /Refused fetch/],
    ['arbitrary query', "fetch('/blog?unapproved=1')", /Refused fetch/],
    ['undeclared script', "import('/_next/static/chunks/unknownmodule.js')", /Refused script/],
    ['socket', "new WebSocket('wss://outside.invalid/example')", /Socket blocked/],
    ['unexpected navigation', "history.pushState({}, '', '/stats')", /Unexpected (history|frame)/],
  ]) {
    await t.test(name, async () => {
      let entered = false, requests;
      await assert.rejects(explore(t, inline(t, code), 800, 'keyboard',
        { wrap: channel => ({ ...channel, arrive() { entered = true; channel.arrive(); } }),
          inspect: paths => { requests = paths; } }), reason);
      assert(!entered);
      assert(requests.length && requests.every(path => path === '/' ||
        (path.startsWith('/_next/') && !path.includes('unknownmodule'))));
    });
  }
});

test('permission to activate Blog cannot authorize a write during the click', options, async t => {
  const site = inline(t, "document.addEventListener('click', () => " +
    "fetch('/blog', { method: 'POST', body: 'example' }), { capture: true, once: true })");
  const stages = [];
  let requests;
  await assert.rejects(explore(t, site, 800, 'click', { wrap: channel => ({
    ...channel,
    confirm(arrived, receipts) {
      const result = channel.confirm(arrived, receipts);
      stages.push(arrived);
      return result;
    },
  }), inspect: paths => { requests = paths; } }), /Refused fetch/);
  assert.deepEqual(stages, [false]);
  assert(!requests.includes('/blog'));
});

// Exercise the same controls through the opt-in policy using disposable
// copies of the owner fixture. The second application stays unmodified.
test('a first-party task cannot authorize another route or action', options, async t => {
  const task = { path: '/blog', label: 'Blog', heading: 'All blog posts', header: true };
  for (const [name, code, reason] of [
    ['external', "fetch('https://outside.invalid/other')", /Refused fetch/],
    ['protected', "fetch('/checkout')", /Refused fetch/],
    ['query', "fetch('/blog?other=1')", /Refused fetch/],
    ['script', "import('/_next/static/chunks/unknownmodule.js')", /Refused script/],
    ['navigation', "history.pushState({}, '', '/stats')", /Unexpected (history|frame)/],
    ['write on activation', "addEventListener('click', () => fetch('/blog', {method:'POST'}), true)", /Refused fetch/],
  ]) {
    await t.test(name, async () => {
      let reads;
      await assert.rejects(explore(t, inline(t, code), 800, 'keyboard', {
        task, inspect: paths => { reads = paths; },
      }), reason);
      assert(reads.length && reads.every(path => path === '/' || path.startsWith('/_next/') && !path.includes('unknownmodule') ||
        name === 'write on activation' && path.includes('?_rsc=')));
    });
  }
});
