import assert from 'node:assert/strict';
import { mkdtempDisposableSync, readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { extract, replayExtraction } from '../references/playwright/zip.mjs';
import { run } from './artifacts.mjs';
import { simulateDocuments, start, transport } from '../references/playwright/document-transport.mjs';
import { workspace } from './workspace.mjs';

const body = `<header><nav aria-label="Primary">
  <button type="button" onfocus="topics.hidden=false">Field notes</button>
  <section hidden id="topics" aria-labelledby="group"><h2 id="group">Coast</h2>
  <a href="/article">Sea birds</a></section></nav></header>
  <footer><a href="/other">Field notes</a><a href="/else">Sea birds</a></footer>`;
const article = `<h1>Sea birds</h1>
  <button type="button" aria-expanded="false" onclick="this.ariaExpanded='true';filters.hidden=false">Habitat</button>
  <div id="filters" hidden><button type="button" aria-expanded="false"
    onclick="this.ariaExpanded='true';options.hidden=false">Estuary</button>
    <label id="options" hidden><input type="checkbox">Mud flats</label></div>`;
const brief = 'Go to field-station.example.org, focus on Field notes in the top nav, ' +
  'activate “Sea birds” under “Coast”, activate Habitat, activate Estuary, then check the box for Mud flats';

function setup(t) {
  const net = transport(t.mock);
  Object.assign(net, { body, article });
  const temp = mkdtempDisposableSync(join(tmpdir(), 'interactive-'));
  const root = temp.path;
  const app = workspace(root, { allowDiscovery: true });
  t.after(async () => { await app.close(); temp.remove(); });
  const preview = (text = brief) => app('explorepreview', { url: start, brief: text });
  const allow = ({ token }, signal) => app('exploreallow', { token }, signal);
  const explore = async text => allow(await preview(text));
  return { net, app, root, preview, allow, explore };
}

test('one decision runs only the named guest journey, with no early lookup or implied save', async t => {
  const { net, app, root, preview, allow } = setup(t);
  const declined = await preview();
  assert.equal(declined.interactive, true);
  assert.equal(declined.problem, undefined);
  assert.deepEqual(declined.remaining.map(s => s.kind), ['focus', 'open', 'open', 'open', 'check']);
  assert.equal((await app('explorestop', { id: declined.id })).reason, 'cancelled');
  await assert.rejects(allow(declined));
  const visit = await preview();
  assert.deepEqual(net.lookups, []);
  const result = await allow(visit);
  assert.equal(result.status, 'complete', JSON.stringify(result));
  await assert.rejects(allow(visit));
  assert.deepEqual(net.requests, ['/', '/article']);
  assert.deepEqual(result.confirmed.map(s => s.check), ['focus', 'destination', 'disclosure', 'disclosure', 'checked']);
  assert.deepEqual((await app('home')).saved, []);
  assert.ok(result.approve);
  const saved = await app('approve', { token: result.approve });
  assert.match(saved.steps[0].instruction, /focus/);
  assert.match(saved.steps.at(-1).instruction, /Check/);
  assert.deepEqual(saved.attempts, []);
  assert.deepEqual((await workspace(root)('open', saved)).steps, saved.steps);
});

test('independent ZIP verifies each interaction and stops on changed scope, navigation or checkbox state', async t => {
  const { app, root, explore } = setup(t);
  const saved = await app('approve', { token: (await explore()).approve });
  const { cwd } = await extract(t, app, await app('export', saved));
  simulateDocuments(cwd, body, article);
  const result = await replayExtraction(cwd);
  assert.equal(result.unassisted.outcome, 'completed');
  assert.equal(result.commandCount, 6);
  assert.equal(result.modelCalls, 0);
  const record = JSON.parse(readFileSync(join(root, readdirSync(root).find(f => f.startsWith('d-')))));
  assert.equal(record.plan.guestPolicy, 2);
  for (const [mode, html, destination, count] of [
    ['moved', body.replace('Primary', 'Other'), article, 0],
    ['changed', body.replace('/article', '/alternate'), article, 1],
    ['checked', body, article.replace('type="checkbox"', 'type="checkbox" checked'), 4],
    ['reset', body, article.replace('type="checkbox"', 'type="checkbox" onclick="return false"'), 4],
    ['outside', body.replace('topics.hidden=false', "location.href='/unrequested'"), article, 0],
  ]) {
    const dir = join(root, mode);
    mkdirSync(dir, { mode: 0o700 });
    simulateDocuments(dir, html, destination);
    const failure = await run(record, 'browser', dir);
    assert.equal(failure.confirmed, count, mode);
    assert.equal(failure.outcome, 'indeterminate', mode);
  }
});

test('hover on a navigation link never follows it, including in the extracted test', async t => {
  const { net, app, explore } = setup(t);
  net.body = '<nav aria-label="Guides"><a href="/hub" onmouseenter="panel.hidden=false">Trails</a>' +
    '<label hidden id="panel"><input type="checkbox">Paved</label></nav>';
  const review = await explore('Hover over Trails in the top nav, then check the Paved checkbox');
  assert.equal(review.confirmed[0].anchor, start + 'hub');
  assert.deepEqual(net.requests, ['/']);
  const saved = await app('approve', { token: review.approve });
  const { cwd } = await extract(t, app, await app('export', saved));
  simulateDocuments(cwd, net.body, '');
  const result = await replayExtraction(cwd);
  assert.equal(result.unassisted.outcome, 'completed');
  assert.equal(result.requests, 1);
});

test('an optional first www redirect pins the landing host and admits only bounded styles and scripts', async t => {
  const { net, app, root, explore } = setup(t);
  const landing = start.replace('https://', 'https://www.');
  net.onRequest = () => {
    const path = net.requests.at(-1);
    net.status = net.requests.length === 1 ? 301 : 200;
    net.headers = net.status === 301 ? { location: landing } : { 'set-cookie': 'test=private' };
    net.body = '<link rel="stylesheet" href="/nav.css"><script defer src="/nav.js"></script>' +
      '<label hidden><input type="checkbox">Coastal</label><img src="/unused">';
    if (path === '/nav.css') {
      net.headers = { 'content-type': 'text/css' };
      net.body = 'label { color: navy; }';
    }
    if (path === '/nav.js') {
      net.headers = { 'content-type': 'application/javascript' };
      net.body = 'document.querySelector("label").hidden=false';
    }
  };
  const result = await explore('Check the Coastal checkbox');
  assert.equal(result.status, 'complete', JSON.stringify(result));
  assert.deepEqual(net.requests.sort(), ['/', '/', '/nav.css', '/nav.js']);
  assert.deepEqual(net.connections.map(c => c.servername), [new URL(start).hostname, ...Array(3).fill(new URL(landing).hostname)]);
  assert(net.connections.every(c => c.method === 'GET' && !c.headers.Cookie && !c.headers.Authorization));
  const saved = await app('approve', { token: result.approve });
  assert.equal(saved.landing, landing);
  assert.equal(workspace(root).handoff(saved.key).landing, landing);
});

test('never widen the first navigation to another path, host, scheme or a redirect chain', async t => {
  const { net, explore } = setup(t);
  const landing = start.replace('https://', 'https://www.');
  net.status = 302;
  for (const location of ['https://unrelated.example.org/', landing + 'other', 'http://www.field-station.example.org/', landing]) {
    net.headers = { location };
    net.requests.length = 0;
    const result = await explore();
    assert.equal(result.status, 'interrupted');
    assert.equal(result.approve, undefined);
    assert.deepEqual(net.requests, location === landing ? ['/', '/'] : ['/']);
  }
});

test('active operations outside scope close the visit before the next action without egress', async t => {
  const { net, explore } = setup(t);
  for (const operation of [
    "fetch('/other')", "fetch('/write',{method:'POST'})", "window.open('/other')",
    "document.body.append(document.createElement('iframe'))", "location.href='/other'",
    "new WebSocket('wss://other.example.org/')", "document.querySelector('form').requestSubmit()",
    "location.hash='outside'", "document.body.append(Object.assign(document.createElement('script'),{src:'https://other.example.org/test.js'}))",
  ]) {
    net.requests.length = 0;
    net.body = '<form></form>' + body.replace('topics.hidden=false', 'topics.hidden=false;' + operation);
    const result = await explore();
    assert.equal(result.reason, 'boundary', operation + ' ' + JSON.stringify(result));
    assert.equal(result.approve, undefined);
    assert.deepEqual(net.requests, ['/'], operation);
    assert.equal(result.commands, 2);
  }
});

test('a disallowed instruction or edited permission never starts the browser', async t => {
  const { net, app, preview, allow } = setup(t);
  for (const text of ['Open Account', 'Go to different.example.org, focus on Field notes', 'Fill a field',
    'Open News, then activate Submit', 'Check the box for Subscribe', 'Follow Help. Never open Help']) {
    const visit = await preview(text);
    assert.ok(visit.problem, text);
    assert.equal((await allow(visit)).status, 'interrupted');
  }
  const { token } = await preview();
  assert.equal((await app('exploreallow', { token, steps: [] })).reason, 'permission');
  await assert.rejects(allow({ token }));
  assert.deepEqual(net.lookups, []);
});

test('focus, hover and activation are distinct and missing sections cannot fall back to other links', async t => {
  const { net, explore } = setup(t);
  net.body = body.replace('onfocus', 'onmouseenter');
  const focus = await explore();
  assert.deepEqual(focus.confirmed.map(s => s.input), ['focus']);
  assert.equal(focus.reason, 'missing');
  const wrong = await explore(brief.replace('focus on', 'hover over').replace('Coast', 'Inland'));
  assert.equal(wrong.reason, 'missing');
  assert.deepEqual(net.requests, ['/', '/']);
  const hover = await explore(brief.replace('focus on', 'hover over'));
  assert.equal(hover.status, 'complete', JSON.stringify(hover));
  assert.equal(hover.confirmed[0].input, 'hover');
  net.body = body.replace('onfocus', 'onclick');
  const click = await explore();
  assert.equal(click.reason, 'missing');
  assert.equal(click.confirmed.length, 1);
});

test('disclosures and checkboxes need independently observed transitions', async t => {
  const { net, explore } = setup(t);
  for (const [change, count, reason] of [
    [article.replace("this.ariaExpanded='true';", ''), 2, 'unconfirmed'],
    [article.replace('type="checkbox"', 'type="checkbox" checked'), 4, 'state'],
    [article.replace('type="checkbox"', 'type="checkbox" onclick="event.preventDefault()"'), 4, 'unconfirmed'],
    [article.replace('type="checkbox"', 'type="checkbox" disabled'), 4, 'unsupported'],
  ]) {
    net.article = change;
    const result = await explore();
    assert.equal(result.reason, reason);
    assert.equal(result.confirmed.length, count);
    assert.equal(result.approve, undefined);
  }
  net.body = '<label><input type="checkbox" checked>Coastal</label>';
  assert.equal((await explore('Uncheck the Coastal checkbox')).status, 'complete');
});

test('a disconnect stops a pending request and consumes the only journey grant', async t => {
  const { net, preview, allow, app } = setup(t);
  const controller = new AbortController();
  const pending = Promise.withResolvers();
  net.hold = pending.resolve;
  const visit = await preview();
  const running = allow(visit, controller.signal);
  await pending.promise;
  await assert.rejects(allow(visit));
  controller.abort();
  const result = await running;
  assert.equal(result.reason, 'cancelled');
  assert.deepEqual(net.requests, ['/']);
  assert.equal((await app('explorestatus', { id: visit.id })).reason, 'cancelled');
  await assert.rejects(allow(visit));
});

test('the checked result, single authority and landing must survive reconstruction', async t => {
  const { app, root, explore } = setup(t);
  const result = await explore();
  const folder = join(root, 'exploration-' + result.id);
  const read = file => JSON.parse(readFileSync(join(folder, file + '.json')));
  const started = read('started');
  const before = read('step-5-before');
  assert.equal(before.authority, started.permission);
  const after = read('step-5-after');
  const box = state => state.observation.browserState.value.controls.find(c => c.role === 'checkbox');
  assert.equal(box(before).checked, false);
  assert.equal(box(after).checked, true);
  box(after).checked = false;
  writeFileSync(join(folder, 'step-5-after.json'), JSON.stringify(after));
  await assert.rejects(app('approve', { token: result.approve }), /could not be verified/);
});

test('an unexpected form, ambiguous name, private host or risky destination cannot be activated', async t => {
  const { net, explore } = setup(t);
  for (const control of [
    '<form><button>Guide</button></form>', '<button type="button">Guide</button>',
    '<a href="/article">Guide</a><a href="/other">Guide</a>',
    '<a href="/checkout">Guide</a>', '<a href="https://localhost/secret">Guide</a>',
    '<a href="/article" download>Guide</a>', '<a href="/article" target="_blank">Guide</a>',
  ]) {
    net.body = control;
    net.requests.length = 0;
    const result = await explore('Open Guide');
    assert.equal(result.status, 'interrupted');
    assert.equal(result.commands, 1);
    assert.deepEqual(net.requests, ['/']);
  }
});

test('screened resource stops distinguish a different site, a query and an unrecognized filename', async t => {
  const { net, explore } = setup(t);
  for (const [url, reason] of [
    ['https://other.example.org/hidden-name.css', 'origin'], ['/hidden-name.css?private=yes', 'query'],
    ['/hidden-name', 'type'],
  ]) {
    net.body = '<link rel="stylesheet" href="' + url + '">' + body;
    net.requests.length = 0;
    const result = await explore();
    assert.equal(result.reason, 'boundary');
    assert.equal(result.boundary, reason);
    assert.equal(result.resource, 'stylesheet');
    assert.deepEqual(net.requests, ['/']);
    assert.doesNotMatch(JSON.stringify(result), /hidden-name|private=yes/);
  }
});

test('a fresh revision grant keeps the original list boundary and rejects a different list', async t => {
  const { app, net, preview, allow } = setup(t);
  const index = '<li aria-label="West"><a href="/notes">Notes</a></li>';
  const next = '<li aria-label="East"><a href="/article">Maps</a></li>';
  let divider = '';
  net.onRequest = () => {
    net.body = net.requests.at(-1) === '/' ? '<ul>' + index + divider + next + '</ul>' : '<h1>Notes</h1>';
  };
  net.article = '<h1>Maps</h1>';
  const original = await allow(await preview('Follow Notes. Stop when the linked page opens.'));
  const { key } = await app('approve', { token: original.approve });
  const change = () => app('revise', { key, request: 'Follow Maps instead' });
  divider = '</ul><ul>';
  assert.equal((await allow(await change())).reason, 'unrelated');
  assert.deepEqual(net.requests, ['/', '/notes', '/']);
  divider = '';
  const revised = await change();
  assert.equal(revised.previousItem, 'West');
  const result = await allow(revised);
  assert.equal(result.status, 'complete', result.reason);
  const saved = await app('approve', { token: result.approve });
  assert.equal(app.handoff(saved.key).steps[0].scopePath.at(-1).name, 'East');
});

test('changed or non-public DNS answers, document redirects and oversized resources cannot produce a candidate', async t => {
  const { net, explore } = setup(t);
  const [original] = net.answers;
  net.answers = ['127.0.0.1', original];
  assert.equal((await explore()).reason, 'unavailable');
  assert.deepEqual(net.connections, []);
  net.answers = [original];
  net.onRequest = () => { net.answers = ['93.184.216.35']; };
  assert.equal((await explore()).boundary, 'address');
  assert.deepEqual(net.requests, ['/']);
  net.answers = [original];
  net.onRequest = () => {
    if (net.requests.at(-1) === '/article') {
      net.headers = { location: start + 'unexpected' };
      net.status = 301;
    }
  };
  assert.equal((await explore()).reason, 'boundary');
  assert.deepEqual(net.requests, ['/', '/', '/article']);
  net.status = 200;
  net.headers = {};
  net.body = '<script src="/bundle.js"></script>' + body;
  net.onRequest = () => {
    if (net.requests.at(-1) === '/bundle.js') {
      net.body = ' '.repeat(2 * 1024 * 1024 + 1);
      net.headers = { 'content-type': 'application/javascript' };
    }
  };
  assert.equal((await explore()).boundary, 'size');
});

test('review expires before DNS and operators can keep document-only exploration', async t => {
  const { root, preview, allow, net } = setup(t);
  t.mock.timers.enable({ apis: ['Date'] });
  const visit = await preview();
  t.mock.timers.tick(300001);
  assert.equal((await allow(visit)).reason, 'expired');
  assert.deepEqual(net.lookups, []);
  assert.throws(() => workspace(root, { allowDiscovery: true, guestMode: 'other' }));
  const restricted = workspace(root, { allowDiscovery: true, guestMode: 'restricted' });
  t.after(restricted.close);
  const blocked = await restricted('explorepreview', { url: start, brief });
  assert.equal(blocked.problem, 'interaction');
  assert.equal(blocked.interactive, undefined);
  assert.deepEqual(net.lookups, []);
});
