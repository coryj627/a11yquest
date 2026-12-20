import assert from 'node:assert/strict';
import { hash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { simulateDocuments, start, transport } from '../references/playwright/document-transport.mjs';
import { extract, replayExtraction, temporary } from '../references/playwright/zip.mjs';
import { render } from '../skills/a11yquest-playwright/scripts/generate.mjs';
import { workspace } from './workspace.mjs';

const path = '/assets/menu.json?locale=en-US';
const bytes = JSON.stringify([{ section: 'Orchard', label: 'Pears', href: '/article' }]);
const rule = { page: start, url: new URL(path, start).href, sha256: hash('sha256', bytes) };
const brief = 'Focus on Field guide in the top nav, activate “Pears” under “Orchard”';
const bag = `const xhr = new XMLHttpRequest();
  xhr.open('GET', '/bag?mode=guest');
  xhr.send();
  fetch('/stats?view=private-marker').catch(() => {});`;
const home = `<nav aria-label="Primary"><a href="/buy-guides">Field guide</a></nav>
<script>
  const nav = document.querySelector('nav');
  const trigger = nav.firstElementChild;
  if (localStorage.length || sessionStorage.length || document.cookie) nav.remove();
  localStorage.setItem('guide', 'private-marker');
  ${bag}
  fetch('${path}').then(r => r.json()).then(([row]) => {
    const section = document.createElement('section');
    section.ariaLabel = row.section;
    const link = document.createElement('a');
    link.href = row.href;
    link.textContent = row.label;
    section.append(link);
    section.hidden = true;
    nav.append(section);
    trigger.onfocus = () => { section.hidden = false; };
  }).catch(() => {});
</script>`;
const article = `<h1>Pears</h1><script>
  if(localStorage.guide !== 'private-marker') document.querySelector('h1').remove();
</script>`;
const data = (body = bytes, type = 'application/json') => ({
  [path]: { headers: { 'content-type': type }, body },
});

function setup(t, menuDataRule = { ...rule }) {
  const net = transport(t.mock);
  Object.assign(net, { body: home, article, scripts: data() });
  const root = temporary(t);
  const app = workspace(root, { allowDiscovery: true, menuDataRule: menuDataRule || undefined });
  t.after(app.close);
  const preview = (text = brief) => app('explorepreview', { url: start, brief: text });
  const allow = ({ token }, signal) => app('exploreallow', { token }, signal);
  const explore = async text => allow(await preview(text));
  return { net, app, root, preview, allow, explore };
}

test('without a menu rule the same page receives no data and cannot be approved', async t => {
  const { net, explore } = setup(t, false);
  const result = await explore();
  assert.equal(result.status, 'interrupted');
  assert.equal(result.reason, 'menuMissing');
  assert.equal(result.withheldFetches, 3);
  assert.equal(result.approve, undefined);
  assert.deepEqual(net.requests, ['/']);
});

test('one decision covers one reviewed menu read and a closed start, with no ambient credentials', async t => {
  const input = { ...rule };
  const { net, app, preview, allow } = setup(t, input);
  input.url = start + 'changed';
  const declined = await preview();
  assert.equal(declined.menuDataPolicy, 1);
  assert.doesNotMatch(JSON.stringify(declined), /menu\.json|sha256|locale/);
  await app('explorestop', { id: declined.id });
  await assert.rejects(allow(declined));
  const plan = await preview();
  assert.deepEqual(net.lookups, []);
  const result = await allow(plan);
  assert.equal(result.status, 'complete', JSON.stringify(result));
  await assert.rejects(allow(plan));
  assert.deepEqual(net.requests, ['/', path, '/article']);
  assert.equal(result.menuReads, 1);
  assert.equal(result.withheldFetches, 2);
  assert.equal(result.withheldBag, 1);
  assert.deepEqual(result.confirmed.map(step => step.input), ['focus', 'click']);
  assert.equal(result.confirmed[0].protectedAnchor, true);
  assert.equal(result.confirmed[0].url, undefined);
  assert.deepEqual(result.confirmed[0].menu, { section: 'Orchard', link: 'Pears' });
  const req = net.connections[1];
  assert.equal(req.method, 'GET');
  assert.deepEqual(req.headers, { Host: new URL(start).hostname, Accept: 'application/json', 'Accept-Encoding': 'identity' });
  assert.equal(req.agent, false);
  assert.equal(req.rejectUnauthorized, true);
  assert.deepEqual((await app('home')).saved, []);
});

for (const input of ['focus', 'hover']) test('fresh menu data ZIP verifies ' + input + ' and the destination independently', async t => {
  const { net, app, root, explore } = setup(t);
  const page = input === 'focus' ? home : home.replace(bag, '').replace('onfocus', 'onmouseenter');
  net.body = page;
  const first = await explore(input === 'focus' ? brief : brief.replace('Focus on', 'Hover over'));
  assert.equal(first.status, 'complete', first.reason);
  const saved = await app('approve', { token: first.approve });
  assert.equal(saved.menuReads, 1);
  const offline = workspace(root);
  t.after(offline.close);
  assert.deepEqual((await offline('open', saved)).steps, saved.steps);
  const { cwd, contents } = await extract(t, offline, await offline('export', saved));
  assert.doesNotMatch(contents.toString(), /private-marker|locale=en-US|\/assets\/menu\.json/);
  assert.match(readFileSync(join(cwd, 'README.txt'), 'utf8'), /one menu file/);
  simulateDocuments(cwd, page, article, false, {}, data());
  const log = await replayExtraction(cwd);
  assert.equal(log.unassisted.outcome, 'completed', JSON.stringify(log));
  assert.equal(log.menuReads, 1);
  assert.equal(log.requests, 3);
  assert.equal(log.commandCount, 3);
  assert.equal(log.modelCalls, 0);
  assert.equal(log.withheldBag, input === 'focus' ? 1 : undefined);
  assert.equal(log.withheldFetches, input === 'focus' ? 2 : undefined);
  assert.doesNotMatch(JSON.stringify(log), /locale=en-US|private-marker/);
  if (input === 'hover') {
    const fresh = await extract(t, offline, await offline('export', saved));
    const surprise = page.replace('<script>', '<script>fetch("/extra?view=guest").catch(() => {});');
    simulateDocuments(fresh.cwd, surprise, article, false, {}, data());
    await assert.rejects(replayExtraction(fresh.cwd), { code: 1, stdout: /^indeterminate / });
    const runs = join(fresh.cwd, 'runs');
    const failed = JSON.parse(readFileSync(join(runs, readdirSync(runs).find(f => f.endsWith('.json')))));
    assert.equal(failed.commandCount, 1);
    assert.equal(failed.requests, 2);
  }
});

test('operator setup rejects unknown fields, ambiguous addresses and unreviewed parameters', t => {
  const root = temporary(t);
  for (const candidate of [
    null, { ...rule, extra: true }, { ...rule, sha256: 'guess' }, { ...rule, page: start + 'checkout' },
    { ...rule, page: 'https://another.example.org/' },
    ...['/assets/menu.json', path + '&token=abc', path + '&locale=en', path + '#fragment',
      '/assets/menu.json?locale=%65n-US', '/assets/menu.json?locale=private', '/assets/menu.json?token=en',
      '/account/menu.json?locale=en', '/checkout/menu.json?locale=en', '/api/data?locale=en',
      '/assets/../menu.json?locale=en'].map(suffix => ({ ...rule, url: start.slice(0, -1) + suffix })),
    { ...rule, url: rule.url.replace('https://', 'https://user@') },
    { ...rule, url: rule.url.replace('https://', 'http://') },
  ]) assert.throws(() => workspace(root, { menuDataRule: candidate }));
});

test('a rule never applies to another page, ordinary navigation, disclosure or client-supplied settings', async t => {
  const { app, preview, net } = setup(t);
  await assert.rejects(app('explorepreview', { brief, url: start, menuDataRule: rule }));
  for (const view of [await preview('Follow Pears'), await preview('Activate Field guide in the top nav, activate “Pears” under “Orchard”'),
    await app('explorepreview', { brief, url: start + 'other' })]) assert.equal(view.menuDataPolicy, undefined);
  assert.deepEqual(net.lookups, []);
});

test('only the checked file can be delivered through the pinned connection', async t => {
  const { net, explore } = setup(t);
  for (const [name, response] of [
    ['HTML', data(bytes, 'text/html')[path]], ['script', data(bytes, 'application/javascript')[path]],
    ['duplicate type', { ...data()[path], distinct: ['application/json', 'text/html'] }],
    ['redirect', { status: 302, headers: { location: start + 'other' } }],
    ['oversize', data(' '.repeat(65537))[path]],
    ...['refresh', 'content-disposition', 'content-encoding'].map(header =>
      [header, { body: bytes, headers: { 'content-type': 'application/json', [header]: 'x' } }]),
  ]) {
    net.scripts = { [path]: response };
    net.requests.length = 0;
    const result = await explore();
    assert.equal(result.reason, 'boundary', name);
    assert.equal(result.approve, undefined);
    assert.deepEqual(net.requests, ['/', path], name);
    if (name === 'oversize') assert.equal(result.boundary, 'size');
  }
  net.onRequest = () => { net.answers = ['127.0.0.1']; };
  net.requests.length = 0;
  assert.equal((await explore()).status, 'interrupted');
  assert.deepEqual(net.requests, ['/']);
});

for (const body of ['null', '42', '<script>no()</script>', Buffer.from([0xff])]) {
  test('a matching digest cannot excuse invalid menu JSON ' + hash('sha256', body).slice(0, 6), async t => {
    const { net, explore } = setup(t, { ...rule, sha256: hash('sha256', body) });
    net.scripts = data(body);
    const result = await explore();
    assert.equal(result.reason, 'boundary');
    assert.deepEqual(net.requests, ['/', path]);
    assert.equal(result.approve, undefined);
  });
}

test('the approved menu cannot be changed, substituted or used as proof during discovery or ZIP replay', async t => {
  const { app, net, root, explore } = setup(t);
  const saved = await app('approve', { token: (await explore()).approve });
  const handoff = app.handoff(saved.key);
  assert.equal(handoff.menuReads, 1);
  assert.doesNotMatch(JSON.stringify(handoff), /locale=en-US|menu\.json|private-marker|sha256/);
  const { plan } = JSON.parse(readFileSync(join(root, readdirSync(root).find(f => f.startsWith('d-')))));
  const pin = plan.menuData;
  for (const change of [{ address: path }, { page: hash('sha256', start + 'else') }, { sha256: 'x' },
    { url: rule.url }, { address: plan.xhrDigest }]) {
    assert.throws(() => render({ ...plan, menuData: { ...pin, ...change } }));
  }
  assert.throws(() => render({ ...plan, menuWait: undefined }));
  const extra = `fetch('${path}').catch(() => {});`;
  for (const [name, html, files, sent, destination = article] of [
    ['missing', home.replace(`fetch('${path}')`, 'Promise.reject()'), data(), ['/']],
    ['changed locale', home.replace('en-US', 'fr-CA'), data(), ['/']],
    ['sensitive', home.replace('locale=en-US', 'token=private-marker'), data(), ['/']],
    ['consequential', home.replace(path, '/checkout?locale=en-US'), data(), ['/']],
    ['authorized header', home.replace(`'${path}'`, `'${path}', {headers:{Authorization:'private-marker'}}`), data(), ['/']],
    ['later page', home, data(), ['/', path, '/article'], article + '<script>' + extra + '</script>'],
    ['late', home.replace('section.hidden = false;', extra), data(), ['/', path]],
    ['repeated', home.replace('nav.append(section);', 'nav.append(section);' + extra), data(), ['/', path]],
    ['different origin', home.replace(path, 'https://other.example.org' + path), data(), ['/']],
    ['changed bytes', home, data(bytes + ' '), ['/', path]],
    ['pre-opened', home.replace('section.hidden = true', 'section.hidden = false'), data(), ['/', path]],
    ['protected link', home.replace('row.href', '"/checkout"'), data(), ['/', path]],
    ['wrong section', home.replace('row.section', '"Other"'), data(), ['/', path]],
    ['different input', home.replace('onfocus', 'onmouseenter'), data(), ['/', path]],
    ['wrong arrival', home, data(), ['/', path, '/article'], '<h1>Other</h1>'],
  ]) {
    Object.assign(net, { body: html, article: destination, scripts: files });
    net.requests.length = 0;
    const attempt = await explore();
    assert.equal(attempt.status, 'interrupted', name);
    assert.equal(attempt.approve, undefined, name);
    assert.deepEqual(net.requests, sent, name);
    const { cwd } = await extract(t, app, await app('export', saved));
    simulateDocuments(cwd, html, destination, false, {}, files);
    await assert.rejects(replayExtraction(cwd), { code: 1, stdout: /^indeterminate / }, name);
    const runs = join(cwd, 'runs');
    const log = JSON.parse(readFileSync(join(runs, readdirSync(runs).find(f => f.endsWith('.json')))));
    assert.equal(log.requests, sent.length, name);
    assert.equal(log.modelCalls, 0, name);
    assert.doesNotMatch(JSON.stringify(log), /locale=en-US|private-marker/);
  }
});

test('cancelling a pending menu read consumes the decision and leaves the next guest empty', async t => {
  const { net, app, preview, allow, explore } = setup(t);
  const pending = Promise.withResolvers();
  net.onRequest = () => { if (net.requests.at(-1) === path) net.hold = pending.resolve; };
  const plan = await preview();
  const controller = new AbortController();
  const visit = allow(plan, controller.signal);
  await Promise.race([pending.promise, visit.then(() => assert.fail('Visit ended early'))]);
  controller.abort();
  assert.equal((await visit).reason, 'cancelled');
  await assert.rejects(allow(plan));
  assert.deepEqual((await app('home')).saved, []);
  assert.deepEqual(net.requests, ['/', path]);
  net.onRequest = net.hold = undefined;
  assert.equal((await explore()).status, 'complete');
  assert.deepEqual(net.requests, ['/', path, '/', path, '/article']);
});

test('the file shares the request budget and cannot turn a direct link into a verified opening', async t => {
  const { net, explore } = setup(t);
  net.body = home.replace(bag, '').replace('section.hidden = true', 'section.hidden = false');
  const exposed = await explore();
  assert.equal(exposed.status, 'interrupted');
  assert.deepEqual(exposed.confirmed, []);
  assert.deepEqual(net.requests, ['/', path]);
  net.requests.length = 0;
  net.body = home.replace(bag, "for(let i=0;i<62;i++) fetch('/info?index='+i).catch(()=>{});");
  const over = await explore();
  assert.equal(over.boundary, 'limit');
  assert.equal(over.menuReads, 1);
  assert.deepEqual(net.requests, ['/', path]);
});

test('an unrelated menu-shaped Fetch stays denied and the saved ZIP requires that denial', async t => {
  const { app, net, explore } = setup(t);
  const unrelated = "fetch('/static/navigation.json?view=compact').catch(() => {});";
  net.body = home.replace(bag, unrelated);
  const result = await explore();
  assert.equal(result.status, 'complete', result.reason);
  assert.equal(result.withheldFetches, 1);
  assert.deepEqual(net.requests, ['/', path, '/article']);
  const saved = await app('approve', { token: result.approve });
  const replay = async html => {
    const { cwd } = await extract(t, app, await app('export', saved));
    simulateDocuments(cwd, html, article, false, {}, data());
    return replayExtraction(cwd);
  };
  const log = await replay(net.body);
  assert.equal(log.unassisted.outcome, 'completed');
  assert.equal(log.requests, 3);
  assert.equal(log.withheldFetches, 1);
  await assert.rejects(replay(home.replace(bag, '')), { code: 1, stdout: /^indeterminate / });
});

test('a late first request stays blocked even if the page delays its own rendering callbacks', async t => {
  const { app, net, explore } = setup(t);
  const saved = await app('approve', { token: (await explore()).approve });
  // The visit must already have closed the file slot before waiting for a
  // rendering turn in the document. Keep unrelated setup denials unchanged.
  const late = home.replace("fetch('" + path + "')", `
    window.requestAnimationFrame = callback => setTimeout(callback, 200);
    addEventListener('load', () => setTimeout(() => fetch('${path}')`)
    .replace('}).catch(() => {});', '}).catch(() => {}), 40));');
  net.body = late;
  net.requests.length = 0;
  const result = await explore();
  assert.deepEqual(net.requests, ['/']);
  assert.equal(result.reason, 'boundary');
  assert.equal(result.approve, undefined);
  const { cwd } = await extract(t, app, await app('export', saved));
  simulateDocuments(cwd, late, article, false, {}, data());
  await assert.rejects(replayExtraction(cwd), { code: 1, stdout: /^indeterminate / });
  const runs = join(cwd, 'runs');
  const failed = JSON.parse(readFileSync(join(runs, readdirSync(runs).find(f => f.endsWith('.json')))));
  assert.equal(failed.requests, 1);
  assert.equal(failed.commandCount, 1);
});
