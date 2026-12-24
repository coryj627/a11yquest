import assert from 'node:assert/strict';
import test from 'node:test';
import { start, transport, simulateDocuments } from '../playwright/document-transport.mjs';
import { extract, replayExtraction, replayResult, temporary } from '../playwright/zip.mjs';
import { workspace } from '../../web/workspace.mjs';
import { trialGuest } from './guest-trial.mjs';
import { headerTrial, watchHeader } from './header-evidence.mjs';

const label = 'Field guides';
const input = { url: start, brief: 'Go to Field guides using the header navigation' };
const nav = '<header><nav><a href="/article">Field guides</a></nav></header>';
const child = '/lazy.js';
const data = 'self.__next_f.push(' + JSON.stringify([1, JSON.stringify(['/article', child])]) + ')';
const html = '<!doctype html><title>Index</title><body>' + nav +
  '<script>self.__next_f=[]</script><script>' + data + '</script><script src="/boot.js"></script>';
const js = body => ({ body, headers: { 'content-type': 'text/javascript', 'content-disposition': 'inline' },
  fields: { 'content-type': ['text/javascript'], 'content-disposition': ['inline'] } });
const scripts = (width = 1000) => ({
  '/boot.js': js(`
    if (localStorage.length || sessionStorage.length || document.cookie) throw Error("guest state");
    sessionStorage.seen = "1";
    function add(path) {
      const script = document.createElement("script");
      script.src = path;
      document.head.appendChild(script);
    }
    if (innerWidth < ${width}) add("/lazy.js");
  `),
  [child]: js('throw Error("undeclared delivery")'),
});

test('a named link and a payload mention cannot repair a missing script declaration', async t => {
  const net = transport(t.mock);
  Object.assign(net, { body: html, scripts: scripts(2000) });
  const create = await trialGuest(t, headerTrial);
  const app = create(t);
  const preview = await app('explorepreview', input);
  assert.equal(preview.remaining[0].name, label);
  assert.equal(preview.problem, undefined);
  const finish = watchHeader(t, label);
  const result = await app('exploreallow', { token: preview.token });
  const report = await finish();
  t.diagnostic(JSON.stringify({ report, status: result.status, reason: result.reason, boundary: result.boundary }));
  assert.equal(result.status, 'interrupted');
  assert.equal(result.boundary, 'scriptSource');
  assert.equal(result.scriptSourceRule, 'missing');
  assert.equal(result.approve, undefined);
  assert.deepEqual(result.confirmed, []);
  assert.equal(report.received, true);
  assert.equal(report.markup.textMatches, 1);
  assert.equal(report.markup.pathMention, true);
  assert.equal(report.markup.refusedPathMention, true);
  assert.deepEqual(net.requests, ['/', '/boot.js', child]);
});

// Same markup and same assets at both widths. A small layout delegates
// the click to the navigation landmark, leaving the anchor unchanged.
const path = '/guides/field';
const sibling = i => '<a href="/page' + i + '">Page ' + i + '</a>';
const all = Array.from({ length: 11 }, (_, i) => sibling(i));
const records = Array.from({ length: 7 }, (_, i) => '<script>self.__next_f.push(' +
  JSON.stringify([1, JSON.stringify([i, path, 'x'.repeat(9800)])]) + ')</script>');
const expanded = '<!doctype html><title>Atlas</title><body><header><nav><a href="' + path + '">' + label + '</a>' +
  all.slice(0, 7).join('') + '</nav></header><main>' + all.slice(7).join('') + '</main>' +
  '<script>self.__next_f=[]</script>' + records.join('') +
  '<script src="/menu.js"></script><script src="/layout.js"></script>';
const assets = {
  '/menu.js': js(`
    if (localStorage.length || sessionStorage.length || document.cookie) throw Error("guest state");
    sessionStorage.seen = "1";
    history.replaceState({__PRIVATE_NEXTJS_INTERNALS_TREE:{tree:["",{children:["__PAGE__",{},null,null,0,""]},null,null,0]}}, "");
  `),
  '/layout.js': js(`
    if (innerWidth < 1000) document.querySelector('nav').addEventListener('click', event => {
      event.preventDefault();
      location.assign('/other');
    });
  `),
  [path]: { body: '<h1>Field guides</h1>' },
};

test('an outstanding script at confirmation prevents the larger header action', async t => {
  const net = transport(t.mock);
  net.body = expanded + '<script>addEventListener("load", () => import("/slow.js"))</script>';
  net.scripts = assets;
  net.connecting = '/slow.js';
  const app = workspace(temporary(t), { allowDiscovery: true, prepared: [] });
  t.after(app.close);
  const preview = await app('explorepreview', input);
  const result = await app('exploreallow', { token: preview.token });
  assert.equal(result.status, 'interrupted');
  assert.equal(result.boundary, 'scriptChanged');
  assert.equal(result.scriptRule, 'pending');
  assert.equal(result.scriptStage, 'connection');
  assert.equal(result.commands, 1);
  assert.equal(result.approve, undefined);
  assert.deepEqual(result.confirmed, []);
  assert.equal(net.connections.at(-1).path, net.connecting);
  assert.deepEqual(net.requests, ['/', '/menu.js', '/layout.js']);
});

test('the same public header evidence and zero direct listeners can precede different clicks', async t => {
  let first;
  for (const width of [1280, 800]) await t.test(String(width), async t => {
    const net = transport(t.mock);
    Object.assign(net, { body: expanded, scripts: assets });
    const create = await trialGuest(t, (insert, edit) => {
      headerTrial(insert, edit);
      edit('web/discovery.mjs', '    const guard = interactive ? await protectInteractive(page, url, counts, signal, landing)',
        '    await page.setViewportSize({ width: ' + width + ', height: 640 });');
    });
    const app = create(t);
    const preview = await app('explorepreview', input);
    const finish = watchHeader(t, label);
    const result = await app('exploreallow', { token: preview.token });
    const report = await finish();
    t.diagnostic(JSON.stringify({ report, status: result.status, reason: result.reason, boundary: result.boundary }));
    assert.equal(report.markup.headerLinks, 8);
    assert.equal(report.markup.relativeLinks, 12);
    assert.equal(report.markup.simplePath, false);
    assert.equal(report.markup.recordBounds, false);
    assert.equal(report.markup.pathMention, true);
    assert.equal(report.live.roleMatches, 1);
    assert.equal(report.live.visible, true);
    assert.equal(report.live.directClicks, 0);
    assert.equal(report.live.incomplete, false);
    assert.equal(report.live.sameLinks, true);
    assert.equal(report.live.samePayload, true);
    if (width === 1280) {
      first = report;
      assert.equal(result.status, 'complete');
      assert.equal(result.confirmed.length, 1);
      assert.deepEqual(net.requests, ['/', '/menu.js', '/layout.js', path]);
    } else {
      assert.deepEqual(report, first);
      assert.equal(result.boundary, 'navigation');
      assert.equal(result.status, 'interrupted');
      assert.deepEqual(result.confirmed, []);
      assert.equal(result.approve, undefined);
      assert.deepEqual(net.requests, ['/', '/menu.js', '/layout.js']);
    }
  });
});

test('an unmodified guest and its ZIP verify the same larger header and independently reject changes', async t => {
  const net = transport(t.mock);
  Object.assign(net, { body: expanded, scripts: assets });
  const app = workspace(temporary(t), { allowDiscovery: true, prepared: [] });
  t.after(app.close);
  const preview = await app('explorepreview', input);
  const result = await app('exploreallow', { token: preview.token });
  t.diagnostic(JSON.stringify({ status: result.status, reason: result.reason, rule: result.scriptRule,
    stage: result.scriptStage, boundary: result.boundary, commands: result.commands, requests: net.requests }));
  assert.equal(result.status, 'complete');
  assert.equal(result.confirmed.length, 1);
  assert.equal(result.confirmed[0].navigation.area, 'header');
  assert.deepEqual(net.requests, ['/', '/menu.js', '/layout.js', path]);
  await assert.rejects(app('exploreallow', { token: preview.token }));
  const saved = await app('approve', { token: result.approve });
  let pin;
  for (const mode of ['unchanged', 'delegated', 'changed', 'heading']) {
    const archive = await app('export', saved);
    pin ??= archive.sha256;
    assert.equal(archive.sha256, pin);
    const { cwd, contents } = await extract(t, app, archive);
    assert.doesNotMatch(contents.toString(), /trial-header|headerSample|headerMarkup|DOMDebugger.getEventListeners|layout\.js/);
    const files = structuredClone(assets);
    if (mode === 'heading') files[path].body = '<h1>Other</h1>';
    if (mode === 'changed') files['/layout.js'].body += '\nvoid 0;';
    simulateDocuments(cwd, expanded, '', false, {}, files, { width: mode === 'delegated' ? 800 : 1280, height: 640 });
    const run = replayExtraction(cwd);
    if (mode === 'unchanged') {
      const replay = await run;
      assert.equal(replay.unassisted.outcome, 'completed');
      assert.equal(replay.unassisted.confirmed.length, 1);
    } else {
      await assert.rejects(run, { code: 1, stdout: /^indeterminate / });
      const replay = replayResult(cwd);
      t.diagnostic(mode + ' ' + JSON.stringify({ boundary: replay.boundary, reason: replay.unassisted.reason,
        requests: replay.requests, rule: replay.scriptRule, commands: replay.commandCount }));
      assert.deepEqual(replay.unassisted.confirmed, []);
      if (mode === 'heading') assert.equal(replay.unassisted.reason, 'outcome');
      else {
        assert.equal(replay.requests, 3);
        if (mode === 'changed') {
          assert.equal(replay.scriptRule, 'response');
          assert.equal(replay.commandCount, 1);
        } else {
          assert.equal(replay.boundary, 'navigation');
          assert.equal(replay.commandCount, 2);
        }
      }
    }
  }
});

test('read the runtime and original header separately without granting the next action', async t => {
  const net = transport(t.mock);
  const setup = scripts();
  setup['/boot.js'] = js(`
    history.replaceState({__PRIVATE_NEXTJS_INTERNALS_TREE:{tree:["",{children:["__PAGE__",{},null,null,0,""]},null,null,0]}}, "");
    document.querySelector("a").addEventListener("click", () => {});
  `);
  Object.assign(net, { body: html, article: '<h1>Field guides</h1><a href="/last">More</a>', scripts: setup });
  const create = await trialGuest(t, headerTrial);
  const app = create(t);
  const preview = await app('explorepreview', { url: start, brief: input.brief + '\nOpen More' });
  assert.equal(preview.remaining.length, 2);
  const finish = watchHeader(t, label);
  const result = await app('exploreallow', { token: preview.token });
  const report = await finish();
  t.diagnostic(JSON.stringify({ report, status: result.status, reason: result.reason }));
  assert.equal(result.status, 'interrupted');
  assert.equal(result.confirmed.length, 1);
  assert.equal(result.approve, undefined);
  assert.deepEqual(net.requests, ['/', '/boot.js', '/article']);
  assert.equal(report.markup.headerLinks, 1);
  assert.equal(report.live.roleMatches, 1);
  assert.equal(report.live.visible, true);
  assert.equal(report.live.directClicks, 1);
  assert.equal(report.live.routerShape, true);
  assert.equal(report.live.samePayload, true);
  assert.equal(report.live.sameLinks, true);
  assert.doesNotMatch(JSON.stringify(report), /Field guides|article|lazy\.js|https/);
});
