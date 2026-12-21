import assert from 'node:assert/strict';
import { hash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { simulateDocuments, start, transport } from '../references/playwright/document-transport.mjs';
import { extract, replayExtraction, temporary } from '../references/playwright/zip.mjs';
import { render } from '../skills/a11yquest-playwright/scripts/generate.mjs';
import { workspace } from './workspace.mjs';

const path = '/static/navigation.json?locale=en';
const page = { page: start, url: new URL(path, start).href };
const trails = { section: 'Hills', label: 'Trails', href: '/article' };
const coves = { section: 'Coast', label: 'Coves', href: '/inlets' };
const ships = { section: 'Coast', label: 'Shipyards', href: '/yards' };
const rule = { ...page, publicLinks: [trails, coves, ships] };
const first = [trails, coves];
const changed = [ships, trails];
const fixed = { ...page, sha256: hash('sha256', JSON.stringify(first)) };
const brief = 'Focus on Places in the top nav, activate “Trails” under “Hills”';
const denials = `const xhr = new XMLHttpRequest();
  xhr.open('GET', '/bag?mode=guest');
  xhr.send();
  fetch('/stats?mode=private-marker').catch(() => {});`;
const home = `<nav aria-label="Main"><a href="/buy-guides">Places</a></nav>
<script>
  const nav = document.querySelector('nav');
  if (localStorage.length || sessionStorage.length || document.cookie) nav.remove();
  localStorage.setItem('visit', 'private-marker');
  ${denials}
  fetch('${path}').then(r => r.json()).then(rows => {
    for (const row of rows) {
      const section = document.createElement('section');
      section.hidden = true;
      section.ariaLabel = row.section;
      const a = document.createElement('a');
      a.textContent = row.label;
      a.href = row.href;
      section.append(a);
      nav.append(section);
    }
    nav.firstElementChild.onfocus = () => {
      for (const section of nav.querySelectorAll('section')) section.hidden = false;
    };
  }).catch(() => {});
</script>`;
const article = `<h1>Trails</h1><script>
  if (localStorage.visit !== 'private-marker') document.querySelector('h1').remove();
</script>`;
const json = rows => ({ [path]: { headers: { 'content-type': 'application/json' },
  body: typeof rows === 'string' ? rows : JSON.stringify(rows) } });
const privateContent = /Shipyards|Coves|\/yards|\/inlets|private-marker|locale=en|@example/;

function setup(t, menuDataRule) {
  const net = transport(t.mock);
  Object.assign(net, { body: home, article, scripts: json(first) });
  const root = temporary(t);
  const app = workspace(root, { allowDiscovery: true, menuDataRule });
  t.after(app.close);
  const preview = (text = brief) => app('explorepreview', { url: start, brief: text });
  const allow = ({ token }) => app('exploreallow', { token });
  const explore = async text => allow(await preview(text));
  return { net, app, root, preview, allow, explore };
}

test('the earlier static rule still stops on a changed set of public links', async t => {
  const { net, explore } = setup(t, fixed);
  assert.equal((await explore()).status, 'complete');
  net.scripts = json(changed);
  const result = await explore();
  assert.equal(result.reason, 'boundary');
  assert.equal(result.approve, undefined);
  assert.deepEqual(net.requests, ['/', path, '/article', '/', path]);
});

test('without an operator rule, page-supplied public metadata never authorizes a menu request', async t => {
  const { net, app, preview, explore } = setup(t);
  net.body = '<script type="application/json">' + JSON.stringify(rule) + '</script>' + home;
  await assert.rejects(app('explorepreview', { url: start, brief, menuDataRule: rule }));
  assert.equal((await preview()).menuDataPolicy, undefined);
  const result = await explore();
  assert.equal(result.status, 'interrupted');
  assert.equal(result.withheldFetches, 3);
  assert.equal(result.approve, undefined);
  assert.deepEqual(net.requests, ['/']);
});

test('the operator snapshot limits changing menus to the requested public link in one decision', async t => {
  const input = structuredClone(rule);
  const { net, app, preview, allow, explore } = setup(t, input);
  input.publicLinks[0].href = '/other';
  const choice = await preview();
  assert.equal(choice.menuDataPolicy, 2);
  assert.doesNotMatch(JSON.stringify(choice), privateContent);
  await app('explorestop', { id: choice.id });
  await assert.rejects(allow(choice));
  assert.deepEqual(net.lookups, []);
  for (const rows of [first, changed, [trails], [coves, ships, trails]]) {
    net.scripts = json(rows);
    const result = await explore();
    assert.equal(result.status, 'complete', JSON.stringify(result));
    assert.equal(result.withheldBag, 1);
    assert.equal(result.withheldFetches, 2);
    assert.equal(result.menuReads, 1);
    assert.deepEqual(result.confirmed.map(s => s.input), ['focus', 'click']);
    assert.equal(result.confirmed[1].url, start + 'article');
    assert.deepEqual(net.requests.splice(0), ['/', path, '/article']);
  }
  assert.deepEqual((await app('home')).saved, []);
});

test('setup requires one bounded, unambiguous set of public links and one exact locale', t => {
  const root = temporary(t);
  for (const candidate of [
    { ...rule, sha256: fixed.sha256 }, { ...rule, verified: true },
    ...['&locale=fr', '&id=123', '#private'].map(part => ({ ...rule, url: page.url + part })),
    ...[[], {}, Array(33).fill(trails), [trails, { ...coves, label: 'TRAILS' }],
      [trails, null], [{ ...trails, section: 'Account' }], [{ ...trails, label: 'Subscribe' }],
      [{ ...trails, label: 'Pat@example.org' }], [{ ...trails, label: 'x'.repeat(81) }],
      [{ ...trails, action: 'get' }], [{ ...trails, href: '/checkout' }],
      [{ ...trails, href: '//another' }], [{ ...trails, href: '/me?id=123' }],
      [{ ...trails, href: '/profiles/4321' }]].map(publicLinks => ({ ...page, publicLinks })),
  ]) assert.throws(() => workspace(root, { menuDataRule: candidate }));
});

test('an unreviewed section or link cannot select a changing feed', async t => {
  const { net, preview } = setup(t, rule);
  for (const text of [brief.replace('Hills', 'Coast'), brief.replace('Trails', 'Peaks')]) {
    assert.equal((await preview(text)).menuDataPolicy, undefined);
  }
  assert.deepEqual(net.lookups, []);
});

for (const method of ['focus', 'hover']) test('independent ZIP checks changed menu rows and ' + method, async t => {
  const { net, app, root, explore } = setup(t, rule);
  const html = method === 'focus' ? home : home.replace(denials, '').replace('onfocus', 'onmouseenter');
  net.body = html;
  const result = await explore(method === 'focus' ? brief : brief.replace('Focus on', 'Hover over'));
  assert.equal(result.status, 'complete', result.reason);
  const saved = await app('approve', { token: result.approve });
  assert.equal(saved.menuDataPolicy, 2);
  const offline = workspace(root);
  t.after(offline.close);
  assert.deepEqual((await offline('open', saved)).steps, saved.steps);
  const handoff = offline.handoff(saved.key);
  assert.equal(handoff.menuDataPolicy, 2);
  assert.doesNotMatch(JSON.stringify(handoff), privateContent);
  const { cwd, contents } = await extract(t, offline, await offline('export', saved));
  assert.doesNotMatch(contents.toString(), privateContent);
  assert.match(readFileSync(join(cwd, 'README.txt'), 'utf8'), /one changing menu/);
  const files = json(changed);
  if (method === 'hover') files[path].headers['cache-control'] = 'public, max-age=60';
  simulateDocuments(cwd, html, article, false, {}, files);
  const log = await replayExtraction(cwd);
  assert.equal(log.unassisted.outcome, 'completed', JSON.stringify(log));
  assert.equal(log.menuReads, 1);
  assert.equal(log.requests, 3);
  assert.equal(log.commandCount, 3);
  assert.equal(log.modelCalls, 0);
  assert.equal(log.withheldBag, method === 'focus' ? 1 : undefined);
  assert.equal(log.withheldFetches, method === 'focus' ? 2 : undefined);
  assert.doesNotMatch(JSON.stringify(log), privateContent);
});

test('changed targets, mixed policies and raw inventories cannot be compiled', async t => {
  const { app, root, explore } = setup(t, rule);
  await app('approve', { token: (await explore()).approve });
  const { plan } = JSON.parse(readFileSync(join(root, readdirSync(root).find(f => f.startsWith('d-')))));
  const pin = plan.menuData;
  assert.doesNotMatch(JSON.stringify(pin), privateContent);
  for (const change of [{ target: pin.publicLinks[0] }, { page: pin.address }, { address: plan.xhrDigest },
    { sha256: fixed.sha256 }, { publicLinks: [] }, { publicLinks: rule.publicLinks },
    { publicLinks: Array(33).fill(pin.target) }, { publicLinks: [pin.target, pin.target] }]) {
    assert.throws(() => render({ ...plan, menuData: { ...pin, ...change } }));
  }
  const [opener, link] = plan.steps;
  assert.throws(() => render({ ...plan, steps: [opener, { ...link, url: start + 'inlets' }] }));
});

test('require a complete unambiguous public response before releasing even one row', async t => {
  const { net, explore } = setup(t, rule);
  const compact = JSON.stringify(first);
  const valid = json(changed)[path];
  const metadata = headers => ({ ...valid, headers: { ...valid.headers, ...headers } });
  for (const [name, reply] of [
    ['missing media type', metadata({ 'content-type': undefined })],
    ['ambiguous media type', { ...valid, distinct: ['application/json', 'text/html'] }],
    ['private', metadata({ 'cache-control': 'private' })],
    ['personalized', metadata({ vary: 'Cookie' })],
    ['cookie', metadata({ 'set-cookie': ['id=private-marker'] })],
    ['oversized', { ...valid, body: ' '.repeat(65537) }],
    ['malformed UTF-8', { ...valid, body: Buffer.from([0xff]) }],
    ['false public claim', { headers: { ...valid.headers, 'cache-control': 'public' },
      body: JSON.stringify([trails, { ...coves, label: 'Pat Smith' }]) }],
    ...[
      ['object', { links: first }], ['empty', []], ['duplicate', [trails, trails]],
      ['too many', Array(33).fill(trails)], ['missing field', [{ section: 'Hills', label: 'Trails' }]],
      ['extra key', [trails, { ...coves, id: 'private-marker' }]],
      ['personal', [trails, { ...coves, label: 'Pat@example.org' }]],
      ['consequential', [trails, { ...coves, href: '/checkout' }]],
      ['mixed fields', [trails, { ...coves, href: ships.href }]],
      ['hidden duplicate key', compact.replace('"Trails"', '"Pat Smith","label":"Trails"')],
      ['noncompact', compact + ' '], ['invalid', '[{'], ['wrong type', [trails, { ...coves, label: 7 }]],
    ].map(([name, rows]) => [name, json(rows)[path]]),
  ]) {
    net.scripts = { [path]: reply };
    const result = await explore();
    assert.equal(result.reason, 'boundary', name);
    assert.equal(result.approve, undefined, name);
    const expected = { 'missing media type': 'missingType', 'ambiguous media type': 'typeFields',
      private: 'menuHeaders', personalized: 'menuHeaders', cookie: 'menuHeaders' }[name];
    assert.equal(result.responseRule, expected, name);
    if (expected) assert.equal(result.resource, 'fetch', name);
    assert.equal(result.menuReads, undefined, name);
    assert.deepEqual(net.requests.splice(0), ['/', path], name);
    assert.doesNotMatch(JSON.stringify(result), privateContent);
  }
});

test('independent discovery and fresh ZIPs stop on mismatches even when the page looks right', async t => {
  const { net, app, explore } = setup(t, rule);
  const saved = await app('approve', { token: (await explore()).approve });
  net.requests.length = 0;
  const pair = ['/', path];
  const extra = "fetch('" + path + "').catch(() => {});";
  for (const [name, html, rows, sent = pair, destination = article, headers = {}] of [
    ['locale', home.replace('locale=en', 'locale=fr'), changed, ['/']],
    ['unreviewed parameter', home.replace('locale=en', 'locale=en&id=123'), changed, ['/']],
    ['write', home.replace("locale=en')", "locale=en',{method:'POST'})"), changed, ['/']],
    ['second read', home.replace('nav.append(section);', 'nav.append(section);' + extra), changed],
    ['personalization', home, changed, pair, article, { vary: 'Cookie' }],
    ['duplicate key', home, JSON.stringify(changed).replace('"Trails"', '"Pat Smith","label":"Trails"')],
    ['missing target', home, [coves, ships]],
    ['unreviewed row', home, [trails, { ...ships, label: 'Pat Smith' }]],
    ['wrong target in file', home, [{ ...trails, href: coves.href }]],
    ['wrong target on page', home.replace('a.href = row.href', 'a.href = "/inlets"'), first],
    ['already exposed', home.replace('section.hidden = true', 'section.hidden = false'), changed],
    ['never opens', home.replace('onfocus', 'onmouseenter'), changed],
    ['wrong heading', home, changed, [...pair, '/article'], '<h1>Other</h1>'],
  ]) {
    const files = json(rows);
    Object.assign(files[path].headers, headers);
    Object.assign(net, { body: html, article: destination, scripts: files });
    const result = await explore();
    assert.equal(result.status, 'interrupted', name);
    assert.equal(result.approve, undefined, name);
    assert.deepEqual(net.requests.splice(0), sent, name);
    const { cwd } = await extract(t, app, await app('export', saved));
    simulateDocuments(cwd, html, destination, false, {}, files);
    await assert.rejects(replayExtraction(cwd), { code: 1, stdout: /^indeterminate / }, name);
    const runs = join(cwd, 'runs');
    const log = JSON.parse(readFileSync(join(runs, readdirSync(runs).find(f => f.endsWith('.json')))));
    assert.equal(log.requests, sent.length, name);
    assert.equal(log.modelCalls, 0, name);
    assert.doesNotMatch(JSON.stringify(log), privateContent);
  }
});
