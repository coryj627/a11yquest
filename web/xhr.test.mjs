import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { chromium } from '../references/ilts-04/node_modules/@playwright/test/index.mjs';
import { simulateDocuments, start, transport } from '../references/playwright/document-transport.mjs';
import { extract, replayExtraction, temporary } from '../references/playwright/zip.mjs';
import { observedContainers } from '../skills/a11yquest-playwright/scripts/discovered.mjs';
import { interactiveTarget, prepareInteractive, verifyInteractive } from '../skills/a11yquest-playwright/scripts/interactive-actions.mjs';
import { workspace } from './workspace.mjs';

const path = '/lookup-marker?area=private-marker';
const request = 'const xhr = new XMLHttpRequest(); xhr.open("GET", "' + path + '");';
const box = '<label><input type="checkbox">Woodland</label>';
const brief = 'Check the Woodland checkbox';
const step = { control: { role: 'checkbox', name: 'Woodland' }, input: 'check', check: 'checked',
  scopePath: [{ role: 'main', name: 'Trails' }] };
const byRole = (scope, { role, name }) => scope.getByRole(role, { name, exact: true });

// The same handler ends loading even when the local index is empty. Only
// the fixture knows which trails a functioning filter should retain.
function trails(event, index) {
  return `<main aria-label="Trails"><p role="status">Loading</p>
    ${box.replace('<input ', '<input disabled ')}
    <ul><li>Forest</li><li>Beach</li></ul></main>
    <script>
      const filter = document.querySelector('input');
      let woodland;
      filter.onchange = () => {
        if (!woodland?.length) return;
        for (const row of document.querySelectorAll('li')) {
          row.hidden = filter.checked && !woodland.includes(row.textContent);
        }
      };
      ${request}
      ${event ? `xhr.addEventListener("${event}", e => {
        if (e.isTrusted && xhr.readyState === 4 && xhr.status === 0) {
          woodland = ${JSON.stringify(index)};
          document.querySelector('[role=status]').textContent = 'Offline';
          filter.disabled = false;
        }
      });` : ''}
      xhr.send();
    </script>`;
}

// Browser-only comparison, never attached to a real visit or to the ZIP.
// Observe listener dispatch in Chromium without replacing XHR or supplying
// any response. Discard call frames and collect only the event kinds.
test('an XHR error callback and a newly usable verified control can coexist with missing data', async t => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  for (const [event, index, expected, observe = true] of [
    ['error', ['Forest'], ['Forest']],
    ['error', [], ['Forest', 'Beach']],
    ['readystatechange', ['Forest'], ['Forest']],
    ['loadend', [], ['Forest', 'Beach']],
    [null, [], ['Forest', 'Beach']],
    // Repeat the decisive pair without debugger pauses.
    ['error', ['Forest'], ['Forest'], false],
    ['error', [], ['Forest', 'Beach'], false],
  ]) {
    const page = await browser.newPage({ offline: true, serviceWorkers: 'block', acceptDownloads: false });
    const calls = [];
    if (observe) {
      const cdp = await page.context().newCDPSession(page);
      cdp.on('Debugger.paused', ({ reason, data }) => {
        if (reason === 'EventListener') calls.push(data.eventName);
        return cdp.send('Debugger.resume');
      });
      await cdp.send('Debugger.enable');
      for (const eventName of ['error', 'readystatechange', 'loadend']) {
        await cdp.send('DOMDebugger.setEventListenerBreakpoint', { targetName: 'XMLHttpRequest', eventName });
      }
    }
    const pending = Promise.withResolvers();
    const errors = [];
    page.on('pageerror', () => errors.push('exception'));
    await page.addInitScript(() => addEventListener('unhandledrejection', () => console.warn('rejection')));
    page.on('console', msg => { if (msg.type() === 'warning') errors.push('warning'); });
    await page.route('**/*', route => {
      if (route.request().isNavigationRequest()) return route.fulfill({ contentType: 'text/html', body: trails(event, index) });
      pending.resolve(route);
    });
    await page.goto(start);
    const route = await pending.promise;
    const req = route.request();
    assert.equal(req.resourceType(), 'xhr');
    const target = await interactiveTarget(page, step, byRole, observedContainers);
    assert.equal(await target.isEnabled(), false);
    const failure = page.waitForEvent('requestfailed', r => r === req);
    await route.abort('blockedbyclient');
    assert.match((await failure).failure().errorText, /^net::ERR_BLOCKED_BY_CLIENT/);
    await page.waitForFunction(() => window.XMLHttpRequest.DONE === xhr.readyState);
    assert.deepEqual(calls, observe && event ? ['listener:' + event] : []);
    assert.equal(await target.isEnabled(), Boolean(event));
    if (event) {
      assert.equal(await page.getByRole('status').innerText(), 'Offline');
      const action = await prepareInteractive(page, target, step);
      try {
        await action.act();
        await verifyInteractive(page, step, byRole, observedContainers);
      } finally { await action.dispose(); }
    }
    assert.deepEqual(await page.getByRole('listitem').allTextContents(), expected);
    assert.deepEqual(errors, []);
    await page.close();
  }
});

const privateData = /lookup-marker|private-marker|other\.example\.org/;
const link = '<a href="/article">Trails</a>';
const actionXHR = box + '<script>document.querySelector("input").onchange=()=>{' + request + 'xhr.send()}</script>';
const direct = '<script>' + request + 'xhr.send()</script>';
const laterBrief = 'Follow Trails, then check the Woodland checkbox';

function setup(t) {
  const root = temporary(t);
  const net = transport(t.mock);
  const app = workspace(root, { allowDiscovery: true });
  t.after(() => app.close());
  const preview = (text = brief) => app('explorepreview', { url: start, brief: text });
  const allow = ({ token }, signal) => app('exploreallow', { token }, signal);
  return { root, net, app, preview, allow };
}

test('a guest never sends XHR, regardless of fallback, timing or a prior blocked fetch', async t => {
  const { root, net, app, preview, allow } = setup(t);
  for (const [home, article, commands, boundary = 'query', resource = 'xhr'] of [
    [trails('error', ['Forest']), null, 1],
    [trails('error', []), null, 1],
    [trails('readystatechange', ['Forest']), null, 1],
    [box + direct, null, 1],
    [box + direct.replace(path, '/lookup-marker'), null, 1, 'type'],
    [box + direct.replace('"GET"', '"POST"'), null, 1, 'request', 'request'],
    [box + direct.replace(path, 'https://other.example.org' + path), null, 1, 'origin', 'request'],
    ['<script>fetch("/local?view=private-marker").catch(()=>{})</script>' + trails('error', ['Forest']), null, 1],
    [actionXHR, null, 2],
    [link, '<h1>Trails</h1>' + box + direct, 2],
  ]) {
    net.body = home;
    net.article = article;
    net.requests.length = net.lookups.length = 0;
    const visit = await preview(article ? laterBrief : brief);
    assert.deepEqual(net.lookups, []);
    const result = await allow(visit);
    assert.equal(result.status, 'interrupted');
    assert.equal(result.reason, 'boundary');
    assert.equal(result.resource, resource);
    assert.equal(result.boundary, boundary);
    assert.equal(result.commands, commands);
    assert.equal(result.blockedRequests, 1);
    assert.equal(result.approve, undefined);
    assert.deepEqual(result.confirmed, []);
    await assert.rejects(allow(visit));
    assert.deepEqual(net.requests, article ? ['/', '/article'] : ['/']);
    assert.equal(net.lookups.length, article ? 3 : 2);
    assert.doesNotMatch(JSON.stringify(result), privateData);
  }
  assert.deepEqual((await app('home')).saved, []);
  for (const file of readdirSync(root, { recursive: true }).filter(name => name.endsWith('.json'))) {
    assert.doesNotMatch(readFileSync(join(root, file), 'utf8'), privateData);
  }
});

test('cancelling a pending setup script prevents its XHR and consumes the guest decision', async t => {
  const { net, app, preview, allow } = setup(t);
  const pending = Promise.withResolvers();
  net.body = box + '<script src="/trails.js"></script>';
  net.scripts = { '/trails.js': { headers: { 'content-type': 'text/javascript' }, body: request + 'xhr.send()' } };
  net.onRequest = () => { if (net.requests.at(-1) === '/trails.js') net.hold = pending.resolve; };
  const controller = new AbortController();
  const visit = await preview();
  const active = allow(visit, controller.signal);
  await pending.promise;
  controller.abort();
  const result = await active;
  assert.equal(result.reason, 'cancelled');
  assert.equal(result.approve, undefined);
  await assert.rejects(allow(visit));
  assert.deepEqual(net.requests, ['/', '/trails.js']);
  net.hold = net.onRequest = undefined;
  const next = await allow(await preview());
  assert.equal(next.resource, 'xhr');
  assert.deepEqual(net.requests, ['/', '/trails.js', '/', '/trails.js']);
  assert.equal((await app('explorestatus', { id: next.id })).reason, 'boundary');
});

test('the same approved ZIP verifies the control independently and stops on XHR drift', async t => {
  const { net, app, preview, allow } = setup(t);
  const home = link + '<script>fetch("' + path + '").catch(()=>{})</script>';
  const heading = '<h1>Trails</h1>';
  const article = heading + box;
  net.body = home;
  net.article = article;
  const result = await allow(await preview(laterBrief));
  assert.equal(result.status, 'complete');
  assert.equal(result.withheldFetches, 1);
  assert.deepEqual(net.requests, ['/', '/article']);
  const saved = await app('approve', { token: result.approve });
  const { cwd, contents } = await extract(t, app, await app('export', saved));
  assert.doesNotMatch(contents.toString(), /lookup-marker|private-marker|DOMDebugger|Debugger\.paused|\/\* author \*\//);
  simulateDocuments(cwd, home, article);
  const pass = await replayExtraction(cwd);
  assert.equal(pass.unassisted.outcome, 'completed');
  assert.equal(pass.unassisted.confirmed.length, 2);
  assert.equal(pass.requests, 2);
  assert.equal(pass.withheldFetches, 1);
  for (const [change, first, next, sent, confirmed] of [
    ['same address switched to XHR', link + direct, article, 1, 0],
    ['additional XHR with an error listener', home + trails('error', ['Forest']), article, 1, 0],
    ['XHR on arrival', home, article + direct, 2, 0],
    ['XHR on check', home, heading + actionXHR, 2, 1],
    ['ineffective check', home, article.replace('<input ', '<input onclick="return false" '), 2, 1],
  ]) {
    const copy = await extract(t, app, await app('export', saved));
    assert(copy.contents.equals(contents), change);
    simulateDocuments(copy.cwd, first, next);
    await assert.rejects(replayExtraction(copy.cwd), { code: 1, stdout: /^indeterminate / });
    const runs = join(copy.cwd, 'runs');
    const receipts = readdirSync(runs).filter(f => f.endsWith('.receipt'));
    assert.equal(receipts.length, 1);
    const receipt = JSON.parse(readFileSync(join(runs, receipts[0])));
    assert.equal(receipt.exit, 1);
    const log = JSON.parse(readFileSync(join(runs, receipt.result)));
    assert.equal(log.scriptSha256, pass.scriptSha256);
    assert.equal(log.unassisted.outcome, 'indeterminate', change);
    assert.equal(log.unassisted.confirmed.length, confirmed, change);
    assert.equal(log.requests, sent, change);
    if (change === 'ineffective check') assert.equal(log.blockedRequests, 0);
    else {
      assert.equal(log.boundary, 'query', change);
      assert.equal(log.blockedRequests, 1, change);
    }
    assert.doesNotMatch(JSON.stringify(log), privateData);
  }
});
