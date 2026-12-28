import assert from 'node:assert/strict';
import { hash } from 'node:crypto';
import dns from 'node:dns/promises';
import { EventEmitter } from 'node:events';
import { mkdtempDisposableSync, readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import test from 'node:test';
import { chromium } from '../references/ilts-04/node_modules/@playwright/test/index.mjs';
import { blockedEvaluation } from '../skills/a11yquest-playwright/scripts/blocked-evaluation.mjs';
import { prepareInteractive } from '../skills/a11yquest-playwright/scripts/interactive-actions.mjs';
import { protectInteractive } from '../skills/a11yquest-playwright/scripts/interactive.mjs';
import { extract, replayExtraction, replayResult } from '../references/playwright/zip.mjs';
import { run } from './artifacts.mjs';
import { simulateDocuments, start, transport } from '../references/playwright/document-transport.mjs';
import { compileInteractive, render } from '../skills/a11yquest-playwright/scripts/generate.mjs';
import { stylesheetPolicy, versionedStyle } from '../skills/a11yquest-playwright/scripts/static-styles.mjs';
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

function setup(t, stylesheetRules) {
  const net = transport(t.mock);
  Object.assign(net, { body, article });
  const temp = mkdtempDisposableSync(join(tmpdir(), 'interactive-'));
  const root = temp.path;
  const app = workspace(root, { allowDiscovery: true, stylesheetRules });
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
  const offline = workspace(root, { guestMode: 'restricted' });
  assert.deepEqual((await offline('open', saved)).steps, saved.steps);
  const packet = offline.handoff(saved.key);
  assert.equal(packet.guestMode, 'interactive');
  assert.deepEqual(packet.steps.map(s => s.observed.verifiedInput), ['focus', 'click', 'click', 'click', 'check']);
  assert.deepEqual(packet.steps[0].observed.after.domFocus.control, packet.steps[0].control);
  for (const { observed } of packet.steps) {
    assert.equal(observed.keyboardReachability, 'unmeasured');
    assert.equal(observed.keyboardActivation, 'unmeasured');
  }
  assert.deepEqual(net.requests, ['/', '/article']);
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
    assert.equal(result.resource, 'document');
    assert.equal(result.responseRule, location === landing ? 'redirectStatus' : 'redirectTarget');
    assert.deepEqual(net.requests, location === landing ? ['/', '/'] : ['/']);
  }
});

test('a withheld external script stops before lookup in a fresh guest and stops a new ZIP replay', async t => {
  const { net, app, preview, allow, explore } = setup(t);
  const goal = 'Go to Guides';
  const clean = '<a href="/article">Guides</a>';
  const script = '<script src="https://other.example.org/hidden-marker.js"></script>';
  net.article = '<h1>Guides</h1>';
  net.body = script + clean;
  const visit = await preview(goal);
  assert.deepEqual(net.lookups, []);
  const stop = await allow(visit);
  assert.equal(stop.status, 'interrupted');
  assert.deepEqual([stop.reason, stop.boundary, stop.resource], ['boundary', 'origin', 'script']);
  assert.deepEqual([stop.commands, stop.requests, stop.blockedRequests], [1, 1, 1]);
  assert.deepEqual(stop.confirmed, []);
  assert.equal(stop.approve, undefined);
  assert.doesNotMatch(JSON.stringify(stop), /other\.example|hidden-marker/);
  await assert.rejects(allow(visit));
  assert.deepEqual(net.requests, ['/']);
  assert.deepEqual([...new Set(net.lookups)], [new URL(start).hostname + '.']);
  assert.equal(net.connections.length, 1);
  assert.deepEqual((await app('home')).saved, []);

  net.body = clean;
  const control = await explore(goal);
  assert.equal(control.status, 'complete');
  const saved = await app('approve', { token: control.approve });
  for (const body of [clean, script + clean]) {
    const { cwd } = await extract(t, app, await app('export', saved));
    simulateDocuments(cwd, body, net.article);
    if (body === clean) {
      assert.equal((await replayExtraction(cwd)).unassisted.outcome, 'completed');
    } else {
      await assert.rejects(replayExtraction(cwd));
      const run = replayResult(cwd).unassisted;
      assert.deepEqual(run.confirmed, []);
      assert.doesNotMatch(JSON.stringify(run), /other\.example|hidden-marker/);
    }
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
  assert.equal(focus.stoppedAt.kind, 'focus');
  assert.equal(focus.commands, 2);
  assert.deepEqual(focus.confirmed, []);
  assert.equal(focus.reason, 'menuMissing');
  const wrong = await explore(brief.replace('focus on', 'hover over').replace('Coast', 'Inland'));
  assert.equal(wrong.reason, 'menuMissing');
  assert.deepEqual(net.requests, ['/', '/']);
  const hover = await explore(brief.replace('focus on', 'hover over'));
  assert.equal(hover.status, 'complete', JSON.stringify(hover));
  assert.equal(hover.confirmed[0].input, 'hover');
  net.body = body.replace('onfocus', 'onclick');
  const click = await explore();
  assert.equal(click.reason, 'menuMissing');
  assert.equal(click.commands, 2);
  assert.equal(click.confirmed.length, 0);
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
    ['/hidden-name', 'type'], ['/hidden-name.bin?v=1', 'stylePath'],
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
  net.requests.length = 0;
  net.body = '<link rel="stylesheet" href="/hidden-name?v=1">' + body;
  const limited = await explore();
  assert.equal(limited.status, 'complete');
  assert.equal(limited.withheldStyles, 1);
  assert.deepEqual(net.requests, ['/', '/article']);
  assert.doesNotMatch(JSON.stringify(limited), /hidden-name/);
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
  net.status = 301;
  net.headers = { location: start.replace('https://', 'https://www.') };
  const redirected = await allow(await change());
  assert.equal(redirected.responseRule, 'redirectLanding');
  assert.equal(redirected.resource, 'document');
  assert.deepEqual(net.requests.splice(2), ['/']);
  net.status = 200;
  net.headers = {};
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

const cssPath = '/layouts/trail-map.css?ver=2.14.7';
const stylesheet = '<link rel="stylesheet" href="' + cssPath + '">';
const map = '<style>label{display:none}</style><label><input type="checkbox">Campsites</label>';
const showMap = 'label{display:block}';
const checkMap = 'Check the Campsites checkbox';

test('a declared stylesheet loads with its exact version under one grant and changes visible controls', async t => {
  const { app, net, preview, allow, root } = setup(t);
  net.body = map;
  const omitted = await allow(await preview(checkMap));
  assert.equal(omitted.reason, 'missing');
  net.body = map + stylesheet;
  net.styles = { [cssPath]: showMap };
  const visit = await preview(checkMap);
  assert.deepEqual(net.requests, ['/']);
  const result = await allow(visit);
  assert.equal(result.status, 'complete', result.boundary);
  assert.deepEqual(net.requests, ['/', '/', cssPath]);
  assert.equal(result.commands, 2);
  assert.equal(net.connections.at(-1).headers.Accept, 'text/css');
  assert.equal(net.connections.at(-1).headers.Cookie, undefined);
  const saved = await app('approve', { token: result.approve });
  const offline = workspace(root);
  const { cwd, contents } = await extract(t, offline, await offline('export', saved));
  for (const text of [JSON.stringify(result), JSON.stringify(offline.handoff(saved.key)), contents.toString()]) {
    assert.doesNotMatch(text, /trail-map|2\.14\.7/);
  }
  simulateDocuments(cwd, net.body, '', false, net.styles);
  const run = await replayExtraction(cwd);
  assert.equal(run.unassisted.outcome, 'completed');
  assert.equal(run.requests, 2);
  assert.doesNotMatch(JSON.stringify(run), /trail-map|2\.14\.7/);
});

test('only exact bounded numeric style versions qualify, never private or ambiguous parameters', () => {
  const css = start + 'theme.css?';
  for (const suffix of ['v=0', 'version=1.25', 'ver=12.0.3']) {
    assert.equal(versionedStyle(css + suffix).href, css + suffix);
  }
  for (const suffix of ['', 'v=', 'v=-1', 'v=01', 'v=1234', 'v=10.0.0.1', 'v=123456789',
    'v=20260510', 'v=1e3', 'v=2.', 'V=1', 'id=1', 'token=123', 'v=private', 'v=test@example.org',
    'v=1&v=1', 'v=1&ver=3', 'v=1&', 'v=1;id=4', 'v=1?x', 'v=1%26key=2', 'v=%31', '%76=1',
    'v=1#', 'v=1#test', 'v=1+2', 'v=1\n', 'ver=2&secret=x']) {
    assert.equal(versionedStyle(css + suffix), undefined, suffix);
  }
  for (const path of ['theme.js', 'secret/theme.css', '../theme.css', 'a%2fb.css', 'theme', 'theme.css/other']) {
    assert.equal(versionedStyle(start + path + '?v=1'), undefined);
  }
  for (const url of ['http://example.org/theme.css?v=1', 'https://user@example.org/a.css?v=1',
    'https://127.0.0.1/a.css?v=1', 'https://example.org:8443/a.css?v=1']) {
    assert.equal(versionedStyle(url), undefined);
  }
});

test('a stylesheet query does not authorize other sites, dynamic parameters, scripts or data requests', async t => {
  const { net, explore } = setup(t);
  const dynamic = '<script>const el=document.createElement("link"); el.rel="stylesheet"; el.href="' +
    cssPath + '"; document.head.append(el)</script>';
  const invalid = [
    stylesheet.replace(cssPath, 'https://other.example.org' + cssPath),
    stylesheet.replace(cssPath, '/auth/theme.css?v=1'),
    stylesheet.replace('ver=2.14.7', 'ver=12345678'),
    stylesheet.replace('ver=2.14.7', 'ver=2&token=canary'),
    stylesheet.replace('ver=2.14.7', 'unknown=12'),
    stylesheet.replace('ver=2.14.7', 'ver=2&ver=3'),
    '<script src="/bundle.js?v=1"></script>',
    '<script>fetch("' + cssPath + '")</script>',
    '<script>location.href="' + cssPath + '"</script>',
    '<style>@import "' + cssPath + '";</style>',
    '<!--' + stylesheet + '-->' + dynamic,
    '<noscript>' + stylesheet + '</noscript>' + dynamic,
    '<script type="text/plain">' + stylesheet + '</script>' + dynamic,
    dynamic,
  ];
  for (const html of invalid) {
    net.requests.length = 0;
    net.body = html + map;
    const result = await explore(checkMap);
    assert.equal(result.reason, 'boundary', html);
    assert.equal(result.commands, 1);
    assert.deepEqual(net.requests, ['/']);
    assert.doesNotMatch(JSON.stringify(result), /trail-map|canary|12345678/);
    assert.equal(result.approve, undefined);
  }
  assert(net.lookups.every(host => host === new URL(start).hostname + '.'));
});

test('query-bearing styles still require CSS and a stable visible control', async t => {
  const { net, explore } = setup(t);
  net.body = stylesheet + map;
  net.styles = { [cssPath]: 'label{display:none}' };
  const hidden = await explore(checkMap);
  assert.equal(hidden.reason, 'missing');
  assert.equal(hidden.commands, 1);
  for (const headers of [{ 'content-type': 'text/html' }, { location: start + 'other' }, { refresh: '1' }]) {
    net.requests.length = 0;
    net.onRequest = () => { net.headers = net.requests.at(-1) === cssPath ? headers : {}; };
    const result = await explore(checkMap);
    assert.equal(result.reason, 'boundary');
    assert.deepEqual(net.requests, ['/', cssPath]);
    assert.equal(result.approve, undefined);
  }
});

test('the same policy is applied to each document and version drift stops replay before the control', async t => {
  const { app, net, explore, root } = setup(t);
  net.body = '<a href="/article">Valley</a>';
  net.article = '<h1>Valley</h1>' + map + stylesheet;
  net.styles = { [cssPath]: showMap };
  const result = await explore('Follow Valley, then check the Campsites checkbox');
  assert.equal(result.status, 'complete', result.reason);
  assert.deepEqual(net.requests, ['/', '/article', cssPath]);
  await app('approve', { token: result.approve });
  const record = JSON.parse(readFileSync(join(root, readdirSync(root).find(f => f.startsWith('d-')))));
  assert.equal(record.plan.styles.length, 2);
  assert.equal(Object.keys(record.plan.styles[0]).length, 0);
  assert.equal(Object.keys(record.plan.styles[1]).length, 1);
  for (const [mode, html, styles] of [
    ['version', net.article.replace('2.14.7', '2.14.8'), { [cssPath.replace('7', '8')]: showMap }],
    ['removed', net.article.replace(stylesheet, '<style>' + showMap + '</style>'), {}],
    ['changed', net.article, { [cssPath]: showMap + 'body{color:navy}' }],
    ['identical', net.article, net.styles],
  ]) {
    const dir = join(root, mode);
    mkdirSync(dir, { mode: 0o700 });
    simulateDocuments(dir, net.body, html, false, styles);
    const replay = await run(record, 'browser', dir);
    const same = mode === 'identical';
    assert.equal(replay.outcome, same ? 'completed' : 'indeterminate', mode);
    assert.equal(replay.commands, same ? 3 : 2, mode);
    const folder = join(dir, 'runs');
    const log = JSON.parse(readFileSync(join(folder, readdirSync(folder).find(f => f.endsWith('.json')))));
    if (!same) assert.equal(log.boundary, 'styleChanged');
    assert.equal(log.requests, ['version', 'removed'].includes(mode) ? 2 : 3, mode);
    assert.doesNotMatch(JSON.stringify(log), /trail-map|2\.14\.[78]/);
  }
});

test('cancelling a pending versioned stylesheet consumes the visit without any control interaction', async t => {
  const { net, preview, allow } = setup(t);
  net.body = stylesheet + map;
  const held = Promise.withResolvers();
  net.onRequest = () => { if (net.requests.at(-1) === cssPath) net.hold = held.resolve; };
  const grant = await preview(checkMap);
  const stop = new AbortController();
  const active = allow(grant, stop.signal);
  await held.promise;
  stop.abort();
  const result = await active;
  assert.equal(result.reason, 'cancelled');
  assert.equal(result.stylesheetStage, undefined);
  assert.equal(result.commands, 1);
  await assert.rejects(allow(grant));
  assert.deepEqual(net.requests, ['/', cssPath]);
});

test('a previous interactive script keeps its query ban and malformed stylesheet checks fail closed', async t => {
  const { app, net, explore, root } = setup(t);
  net.body = map + '<style>' + showMap + '</style>';
  const result = await explore(checkMap);
  await app('approve', { token: result.approve });
  const saved = JSON.parse(readFileSync(join(root, readdirSync(root).find(f => f.startsWith('d-')))));
  assert.deepEqual(saved.plan.styles, [{}]);
  for (const styles of [null, [], [{}, {}], [{ 'raw-url': 'value' }], [{ ['b'.repeat(64)]: 'value' }]]) {
    assert.throws(() => render({ ...saved.plan, styles }));
  }
  delete saved.plan.storagePolicy;
  delete saved.plan.scriptPolicy;
  delete saved.plan.scripts;
  delete saved.plan.styles;
  const dir = join(root, 'previous');
  mkdirSync(dir, { mode: 0o700 });
  simulateDocuments(dir, stylesheet + map, '', false, { [cssPath]: showMap });
  const replay = await run(saved, 'browser', dir);
  assert.equal(replay.outcome, 'indeterminate');
  assert.equal(replay.commands, 1);
  assert.doesNotMatch(readFileSync(join(dir, 'journey.spec.mjs'), 'utf8'), /stylesheetPolicy|versionedStyle/);
});

test('styles must belong to the current document before any late or injected load', async t => {
  const { net, explore } = setup(t);
  net.styles = { [cssPath]: showMap };
  net.body = stylesheet + '<a href="/article">Ridge</a>';
  net.article = '<h1>Ridge</h1><script>document.head.append(Object.assign(document.createElement("link"),' +
    '{rel:"stylesheet",href:"' + cssPath + '"}))</script>' + map;
  const result = await explore('Follow Ridge, then check the Campsites checkbox');
  assert.equal(result.reason, 'boundary');
  assert.equal(result.boundary, 'styleSource');
  assert.deepEqual(net.requests, ['/', cssPath, '/article']);
  assert.equal(result.approve, undefined);
});

const theme = '/assets/styles?theme=dark';
const linkedTheme = '<link rel="stylesheet" href="' + theme + '">';
const reviewed = (path = theme, css = showMap) => ({ url: new URL(path, start).href, sha256: hash('sha256', css) });

test('operator rules require exact public static addresses, closed parameter choices and trusted CSS digests', t => {
  const root = mkdtempDisposableSync(join(tmpdir(), 'rules-'));
  t.after(() => root.remove());
  const create = stylesheetRules => workspace(root.path, { allowDiscovery: true, stylesheetRules });
  const invalid = ['http://example.org/styles?theme=dark', 'https://user@example.org/styles?theme=dark',
    'https://127.0.0.1/styles?theme=dark', 'https://*.example.org/styles?theme=dark',
    '/account/styles?theme=dark', '/submit?theme=dark', '/assets/styles.js?theme=dark', '/theme.css?theme=dark',
    '/styles', '/styles?v=123456', '/styles?token=dark', '/styles?theme=canary', '/styles?theme=dark#',
    '/styles?theme=%64ark', '/styles?theme=Dark', '/styles?theme=dark&theme=light', '/styles?theme=dark&secret=canary'];
  for (const rules of [null, {}, [null], [{}], [reviewed(), reviewed()], Array(17).fill(reviewed()),
    [{ ...reviewed(), sha256: 'canary' }], [{ ...reviewed(), allowUnknown: true }],
    ...invalid.map(url => [{ ...reviewed(), url: url.startsWith('/') ? start.slice(0, -1) + url : url }])]) {
    assert.throws(() => create(rules), { message: 'Check the operator stylesheet rules.' });
  }
});

test('the default stops before dispatch, including when a client proposes its own operator rule', async t => {
  const { net, app, explore } = setup(t);
  net.body = map + linkedTheme;
  await assert.rejects(app('explorepreview', { url: start, brief: checkMap, stylesheetRules: [reviewed()] }));
  const result = await explore(checkMap);
  assert.equal(result.boundary, 'stylePath');
  assert.deepEqual(net.requests, ['/']);
});

test('replay recognizes only the current document’s reviewed addresses at the first stylesheet check', () => {
  const recorded = reviewed();
  const other = reviewed('/static/theme?theme=light');
  const guard = stylesheetPolicy(undefined, undefined, assert);
  guard.expect([{}, { [hash('sha256', recorded.url)]: recorded.sha256 }]);
  guard.document(start, Buffer.alloc(0));
  assert(!guard.listed(recorded.url));
  guard.confirm();
  guard.document(start + 'article', Buffer.alloc(0));
  assert(guard.listed(recorded.url));
  assert(!guard.listed(other.url));
});

test('one informed visit checks operator CSS before use and only the observed pair reaches the ZIP', async t => {
  const rules = [reviewed(), reviewed('/static/theme?theme=light', 'body{color:pink}')];
  const { app, net, preview, allow, root } = setup(t, rules);
  net.body = map + linkedTheme;
  net.styles = { [theme]: showMap };
  const declined = await preview(checkMap);
  assert.equal(declined.stylePolicy, 2);
  await app('explorestop', { id: declined.id });
  await assert.rejects(allow(declined));
  const visit = await preview(checkMap);
  rules[0].sha256 = '0'.repeat(64);
  rules.pop();
  assert.deepEqual(net.lookups, []);
  const result = await allow(visit);
  assert.equal(result.status, 'complete', result.boundary);
  await assert.rejects(allow(visit));
  assert.deepEqual(net.requests, ['/', theme]);
  assert.equal(result.confirmed[0].check, 'checked');
  const saved = await app('approve', { token: result.approve });
  const reopened = workspace(root, { stylesheetRules: [reviewed(theme, 'different')] });
  assert.equal((await reopened('open', saved)).stylePolicy, 2);
  const { cwd, contents } = await extract(t, reopened, await reopened('export', saved));
  const record = JSON.parse(readFileSync(join(root, readdirSync(root).find(f => f.startsWith('d-')))));
  assert.deepEqual(record.plan.styles, [{ [hash('sha256', reviewed().url)]: reviewed().sha256 }]);
  assert.throws(() => render({ ...record.plan, stylePolicy: 3 }));
  const { stylePolicy, ...earlier } = record.plan;
  assert.equal(stylePolicy, 2);
  assert.doesNotMatch(render(earlier), /operatorStyle|listed\(|inventory\?/);
  for (const data of [visit, result, record, reopened.handoff(saved.key), contents.toString()]) {
    assert.doesNotMatch(JSON.stringify(data), /assets\/styles|theme=dark|static\/theme|theme=light/);
    assert(!JSON.stringify(data).includes(hash('sha256', 'body{color:pink}')));
  }
  simulateDocuments(cwd, net.body, '', false, net.styles);
  const replay = await replayExtraction(cwd);
  assert.equal(replay.unassisted.outcome, 'completed');
  assert.equal(replay.requests, 2);
  for (const [mode, html, css, count] of [
    ['address', map + linkedTheme.replace(theme, '/static/theme?theme=light'), showMap, 1],
    ['content', net.body, showMap + 'body{color:blue}', 2],
    ['removed', map + '<style>' + showMap + '</style>', '', 1],
  ]) {
    const dir = join(root, mode);
    mkdirSync(dir, { mode: 0o700 });
    simulateDocuments(dir, html, '', false, { [theme]: css });
    const failure = await run(record, 'browser', dir);
    assert.equal(failure.outcome, 'indeterminate', mode);
    assert.equal(failure.confirmed, 0);
    const runs = join(dir, 'runs');
    const log = JSON.parse(readFileSync(join(runs, readdirSync(runs).find(f => f.endsWith('.json')))));
    assert.equal(log.requests, count);
    assert.doesNotMatch(JSON.stringify(log), /assets\/styles|theme=dark|static\/theme|theme=light/);
  }
});

test('an operator rule cannot authorize another origin, a new parameter or a script-created request', async t => {
  const { net, app, allow, preview, explore } = setup(t, [reviewed()]);
  const elsewhere = await app('explorepreview', { url: 'https://another.example.org/', brief: checkMap });
  assert.equal(elsewhere.stylePolicy, 1);
  net.body = linkedTheme + map;
  assert.equal((await allow(elsewhere)).boundary, 'stylePath');
  assert.deepEqual(net.requests, ['/']);
  const grant = await preview(checkMap);
  assert.equal((await app('exploreallow', { token: grant.token, stylesheetRules: [] })).reason, 'permission');
  await assert.rejects(allow(grant));
  assert.deepEqual(net.requests, ['/']);
  const dynamic = '<script>document.head.append(Object.assign(document.createElement("link"),' +
    '{rel:"stylesheet",href:"' + theme + '"}))</script>';
  for (const html of [
    omitted, linkedTheme.replace('dark', 'light'), linkedTheme.replace('dark', 'dark&token=canary'),
    linkedTheme.replace('dark', 'dark&theme=dark'), linkedTheme.replace('theme=', 'unknown='),
    linkedTheme.replace('dark', '%64ark'), linkedTheme.replace('/assets/', '/static/'),
    linkedTheme.replace(theme, 'https://another.example.org' + theme), dynamic,
    '<style>@import "' + theme + '"</style>', '<script src="' + theme + '"></script>',
    '<script>location.href="' + theme + '"</script>', '<script>fetch("' + theme + '")</script>',
  ]) {
    net.requests.length = 0;
    net.body = html + map;
    const outcome = await explore(checkMap);
    assert.equal(outcome.reason, 'boundary', html);
    assert.equal(outcome.approve, undefined);
    assert.deepEqual(net.requests, ['/'], html);
    assert.doesNotMatch(JSON.stringify(outcome), /theme=|canary|assets\/styles/);
  }
  net.requests.length = 0;
  net.body = linkedTheme + map;
  net.onRequest = () => {
    net.status = net.requests.length === 1 ? 301 : 200;
    net.headers = net.status === 301 ? { location: start.replace('https://', 'https://www.') } : {};
  };
  assert.equal((await explore(checkMap)).boundary, 'stylePath');
  assert.deepEqual(net.requests, ['/', '/']);
});

test('a listed URL still needs the reviewed bytes, CSS response and visible control', async t => {
  const hidden = '/static/stylesheet?media=print';
  const hideMap = 'label{display:none}';
  const { net, explore } = setup(t, [reviewed(), reviewed(hidden, hideMap)]);
  net.body = map + linkedTheme;
  net.styles = { [theme]: showMap + '/*changed*/', [hidden]: hideMap };
  assert.equal((await explore(checkMap)).boundary, 'styleChanged');
  net.styles[theme] = showMap;
  net.onRequest = () => { net.headers = net.requests.at(-1) === theme ? { 'content-type': 'text/html' } : {}; };
  assert.equal((await explore(checkMap)).boundary, 'response');
  net.body = map + linkedTheme.replace(theme, hidden);
  const absent = await explore(checkMap);
  assert.equal(absent.reason, 'missing');
  assert.equal(absent.approve, undefined);
  assert.deepEqual(net.requests, ['/', theme, '/', theme, '/', hidden]);
});

test('a new page needs its own static declaration even when both kinds of stylesheet are allowed', async t => {
  const { net, explore } = setup(t, [reviewed()]);
  net.body = linkedTheme + '<a href="/article">Valley</a>';
  net.styles = { [theme]: showMap, [cssPath]: 'body{color:black}' };
  const task = 'Follow Valley, then check the Campsites checkbox';
  net.article = '<h1>Valley</h1>' + map + stylesheet + linkedTheme;
  const allowed = await explore(task);
  assert.equal(allowed.status, 'complete');
  assert.deepEqual(net.requests.slice(0, 3), ['/', theme, '/article']);
  assert.deepEqual(net.requests.slice(3).sort(), [cssPath, theme].sort());
  net.requests.length = 0;
  net.article = '<h1>Valley</h1>' + map + '<script>document.head.append(Object.assign(document.createElement("link"),' +
    '{rel:"stylesheet",href:"' + theme + '"}))</script>';
  const stopped = await explore(task);
  assert.equal(stopped.boundary, 'styleSource');
  assert.deepEqual(net.requests, ['/', theme, '/article']);
});

const omittedPath = '/assets/palette?scheme=canary';
const omitted = '<link rel="stylesheet" href="' + omittedPath + '">';

test('a declared unsupported stylesheet stays unsent through a verified journey and clean ZIP replay', async t => {
  const { app, net, preview, allow, root } = setup(t);
  net.body = omitted + body;
  net.styles = { [omittedPath]: '*{display:none}' };
  const visit = await preview();
  assert.deepEqual(net.lookups, []);
  const result = await allow(visit);
  assert.equal(result.status, 'complete', result.boundary);
  assert.deepEqual(net.requests, ['/', '/article']);
  assert.equal(result.blockedRequests, 0);
  assert.equal(result.withheldStyles, 1);
  assert.deepEqual(result.confirmed.map(s => s.check), ['focus', 'destination', 'disclosure', 'disclosure', 'checked']);
  await assert.rejects(allow(visit));
  const saved = await app('approve', { token: result.approve });
  assert.equal(saved.withheldStyles, 1);
  const offline = workspace(root);
  const exported = await offline('export', saved);
  assert.equal(exported.withheldStyles, 1);
  assert.equal(offline.handoff(saved.key).withheldStyles, 1);
  const { cwd, contents } = await extract(t, offline, exported);
  assert.match(readFileSync(join(cwd, 'README.txt'), 'utf8'), /without loading/);
  assert.doesNotMatch(readFileSync(join(cwd, 'journey.spec.mjs'), 'utf8'), /inventory\?|styles\.listed|\/\* omit/);
  const record = JSON.parse(readFileSync(join(root, readdirSync(root).find(f => f.startsWith('d-')))));
  const pin = hash('sha256', new URL(omittedPath, start).href);
  assert.deepEqual(record.plan.styles, [{ [pin]: 'withheld' }, {}]);
  const { withheldStyles, ...previous } = record.plan;
  assert.equal(withheldStyles, 1);
  assert.throws(() => render(previous));
  for (const count of [0, -1, 1.1, 2, 65, '1']) assert.throws(() => render({ ...previous, withheldStyles: count }));
  assert.throws(() => render({ ...record.plan, stylePolicy: 2 }));
  for (const value of [result, saved, exported.inventory, record, offline.handoff(saved.key), contents.toString()]) {
    assert.doesNotMatch(JSON.stringify(value), /canary|assets\/palette/);
  }
  simulateDocuments(cwd, net.body, article, false, net.styles);
  const replay = await replayExtraction(cwd);
  assert.equal(replay.unassisted.outcome, 'completed');
  assert.equal(replay.requests, 2);
  assert.equal(replay.withheldStyles, 1);
  assert.doesNotMatch(JSON.stringify(replay), /canary|assets\/palette/);
  for (const [name, first, second, expected, sent] of [
    ['removed', body, article, 0, 1],
    ['changed', net.body.replace('canary', 'other'), article, 0, 1],
    ['added', net.body + omitted.replace('canary', 'other'), article, 0, 1],
    ['moved', body, omitted + article, 0, 1],
    ['repeated', net.body, omitted + article, 1, 2],
    ['scope', net.body.replace('Primary', 'Secondary'), article, 0, 1],
    ['effect', net.body, article.replace('type="checkbox"', 'type="checkbox" onclick="return false"'), 4, 2],
  ]) {
    const dir = join(root, name);
    mkdirSync(dir, { mode: 0o700 });
    simulateDocuments(dir, first, second, false, net.styles);
    const failure = await run(record, 'browser', dir);
    assert.equal(failure.outcome, 'indeterminate', name);
    assert.equal(failure.confirmed, expected, name);
    const runs = join(dir, 'runs');
    const log = JSON.parse(readFileSync(join(runs, readdirSync(runs).find(f => f.endsWith('.json')))));
    assert.equal(log.requests, sent, name);
    assert.doesNotMatch(JSON.stringify(log), /canary|assets\/palette/);
  }
});

test('withholding never supplies a missing control, resolves ambiguity or substitutes an effect', async t => {
  const { net, explore } = setup(t);
  net.styles = { [omittedPath]: showMap };
  for (const [html, reason] of [
    [map, 'missing'],
    [map + map + '<style>' + showMap + '</style>', 'indistinguishable'],
    ['<label><input type="checkbox" onclick="return false">Campsites</label>', 'unconfirmed'],
  ]) {
    net.body = omitted + html;
    net.requests.length = 0;
    const result = await explore(checkMap);
    assert.equal(result.reason, reason);
    assert.equal(result.withheldStyles, 1);
    assert.equal(result.approve, undefined);
    assert.deepEqual(net.requests, ['/']);
  }
});

test('a withheld stylesheet cannot excuse another boundary or a late or undeclared request', async t => {
  const { net, explore } = setup(t);
  const dynamic = 'document.head.append(Object.assign(document.createElement("link"),' +
    '{rel:"stylesheet",href:"' + omittedPath + '"}))';
  const visible = '<label><input type="checkbox">Campsites</label>';
  for (const html of [
    '<script>' + dynamic + '</script>',
    '<noscript>' + omitted + '</noscript><script>' + dynamic + '</script>',
    '<style>@import "' + omittedPath + '";</style>',
    omitted.replace(omittedPath, 'https://other.example.org' + omittedPath),
    omitted.replace('/assets/', '/checkout/'), omitted.replace('/assets/', '/login/'),
    omitted + '<script src="/data?mode=canary"></script>',
    omitted + '<script>fetch("' + omittedPath + '")</script>',
    omitted + '<script>location.href="' + omittedPath + '"</script>',
    '<script>document.addEventListener("input", () => ' + dynamic + ')</script>',
  ]) {
    net.requests.length = 0;
    net.body = html + visible;
    const outcome = await explore(checkMap);
    assert.equal(outcome.reason, 'boundary', html);
    assert.equal(outcome.approve, undefined);
    assert.deepEqual(net.requests, ['/'], html);
    assert.doesNotMatch(JSON.stringify(outcome), /canary|assets\/palette/);
  }
  net.requests.length = 0;
  net.body = Array.from({ length: 64 }, (_, i) => omitted.replace('canary', 'color' + i)).join('') + visible;
  assert.equal((await explore(checkMap)).boundary, 'limit');
  assert.deepEqual(net.requests, ['/']);
});

test('withholding preserves the verified CSS requirement and isolates omissions by document', async t => {
  const { app, net, explore } = setup(t);
  const other = omitted.replace('canary', 'other');
  net.body = omitted + '<a href="/article">Valley</a>';
  net.article = '<h1>Valley</h1>' + map + stylesheet + other;
  net.styles = { [cssPath]: showMap };
  const result = await explore('Follow Valley, then check the Campsites checkbox');
  assert.equal(result.status, 'complete', result.boundary);
  assert.equal(result.withheldStyles, 2);
  assert.deepEqual(net.requests, ['/', '/article', cssPath]);
  const saved = await app('approve', { token: result.approve });
  const { cwd } = await extract(t, app, await app('export', saved));
  simulateDocuments(cwd, net.body, net.article, false, net.styles);
  const replay = await replayExtraction(cwd);
  assert.equal(replay.unassisted.outcome, 'completed');
  assert.equal(replay.withheldStyles, 2);
  assert.equal(replay.requests, 3);
  net.onRequest = () => { net.headers = net.requests.at(-1) === cssPath ? { 'content-type': 'text/html' } : {}; };
  assert.equal((await explore('Follow Valley, then check the Campsites checkbox')).boundary, 'response');
});

test('a handled setup failure retains the script, stylesheet and scoped navigation checks across pages', async t => {
  const { net, app, explore } = setup(t);
  const background = 'fetch("/events?item=private-marker").catch(()=>document.querySelector("button").hidden=false)';
  net.body = omitted + body.replace('<button ', '<button hidden ') + '<script src="/load.js"></script>';
  net.scripts = { '/load.js': { headers: { 'content-type': 'application/x-javascript' }, body: background } };
  const result = await explore();
  assert.equal(result.status, 'complete', result.boundary);
  assert.deepEqual(result.confirmed.map(s => s.check), ['focus', 'destination', 'disclosure', 'disclosure', 'checked']);
  assert.deepEqual(net.requests, ['/', '/load.js', '/article']);
  const saved = await app('approve', { token: result.approve });
  const { cwd, contents } = await extract(t, app, await app('export', saved));
  assert.doesNotMatch(contents.toString(), /private-marker|load\.js|canary/);
  simulateDocuments(cwd, net.body, article, false, {}, net.scripts);
  const replay = await replayExtraction(cwd);
  assert.equal(replay.unassisted.outcome, 'completed');
  assert.equal(replay.commandCount, 6);
  assert.equal(replay.requests, 3);
  assert.equal(replay.withheldFetches, 1);
  assert.equal(replay.withheldStyles, 1);
  assert.equal(replay.legacyScripts, 1);
  net.body = net.body.replace('topics.hidden=false', 'topics.hidden=false;fetch(\'/events?item=private-marker\').catch(()=>{})');
  net.requests.length = 0;
  const stopped = await explore();
  assert.equal(stopped.reason, 'boundary');
  assert.equal(stopped.approve, undefined);
  assert.deepEqual(net.requests, ['/', '/load.js']);
});

const menuAddress = '/menu-data-marker?language=private-marker';
const menuLoad = (path = menuAddress) => `<script>
  const request = new XMLHttpRequest();
  request.open('GET', '${path}');
  request.send();
</script>`;
const menuOnly = 'Focus on Field notes in the top nav\nFollow Sea birds under Coast';
const alreadyOpen = body.replace(' hidden id="topics"', ' id="topics"').replace('onfocus=', 'data-onfocus=');

test('a visible link and matching arrival alone cannot prove that a menu opened after a setup denial', async t => {
  const { app, net, explore } = setup(t);
  // The ordinary focus, link and heading checks can all succeed on a menu
  // that never opened. Keep this control separate from the XHR decision.
  net.body = alreadyOpen;
  const direct = await explore(menuOnly);
  assert.equal(direct.status, 'complete');
  assert.equal(direct.confirmed[0].menu, undefined);
  net.body += menuLoad();
  net.requests.length = 0;
  const rejected = await explore(menuOnly);
  assert.equal(rejected.status, 'interrupted');
  assert.deepEqual(net.requests, ['/']);
  assert(!rejected.approve);
  net.body = body + menuLoad();
  const result = await explore();
  assert.equal(result.status, 'complete', result.reason);
  assert.equal(result.withheldXHR, 1);
  assert.deepEqual(result.confirmed.map(s => s.check), ['focus', 'destination', 'disclosure', 'disclosure', 'checked']);
  assert.deepEqual(result.confirmed[0].menu, { section: 'Coast', link: 'Sea birds' });
  assert.deepEqual(net.requests, ['/', '/', '/article']);
  assert.deepEqual((await app('home')).saved, []);
});

const menuStart = body.replace('type="button"', 'disabled type="button" aria-controls="topics"') +
  menuLoad().replace('request.send()', `
    const empty = !sessionStorage.length && !localStorage.length && !document.cookie;
    request.onerror = () => {
      localStorage.setItem('private-state', 'local-marker');
      sessionStorage.setItem('private-state', 'session-marker');
      document.querySelector('button').disabled = !empty;
    };
    request.send()`);
const menuArticle = article + `<script>
  if (sessionStorage.getItem('private-state') !== 'session-marker' ||
      localStorage.getItem('private-state') !== 'local-marker') document.querySelector('h1').remove();
</script>`;
const privateMenu = /menu-data-marker|private-marker|local-marker|session-marker|private-state/;

const bagAddress = '/shop/bag/menu-data-marker?language=private-marker';
const bagStart = menuStart.replace(menuAddress, bagAddress);

for (const bag of [false, true]) test('one menu ZIP repeats the blocked ' + (bag ? 'bag' : 'ordinary') +
  ' request, newly exposed link and exact arrival in a fresh guest', async t => {
  const homePage = bag ? bagStart : menuStart;
  const address = bag ? bagAddress : menuAddress;
  const { app, net, root, preview, allow, explore } = setup(t);
  Object.assign(net, { body: homePage, article: menuArticle });
  const visit = await preview();
  assert.equal(visit.xhrPolicy, 3);
  assert.deepEqual(net.lookups, []);
  const result = await allow(visit);
  assert.equal(result.status, 'complete', result.reason);
  assert.equal(result.commands, 6);
  assert.equal(result.withheldFetches, 1);
  assert(result.approve);
  await assert.rejects(allow(visit));
  const saved = await app('approve', { token: result.approve });
  assert.match(saved.steps[0].outcome, /focus.*Coast.*Sea birds/);
  const { plan } = JSON.parse(readFileSync(join(root, readdirSync(root).find(f => f.startsWith('d-')))));
  assert.equal(plan.withheldBag, bag ? 1 : undefined);
  assert.equal(plan.xhrDigest, hash('sha256', new URL(address, start).href));
  for (const invalid of [0, 2, true]) assert.throws(() => render({ ...plan, withheldBag: invalid }));
  if (!bag) assert.doesNotMatch(render(plan), /blockMenuBag|withheldBag/);
  const stripped = structuredClone(plan);
  delete stripped.steps[0].menu;
  assert.throws(() => render(stripped));
  assert.throws(() => render({ ...plan, xhrDigest: undefined }));
  stripped.steps[0].menu = { section: 'Coast', link: 'Other birds' };
  assert.throws(() => render(stripped));
  const next = await explore(menuOnly);
  assert.equal(next.status, 'complete', next.reason);
  assert.deepEqual(net.requests, ['/', '/article', '/', '/article']);
  const offline = workspace(root);
  t.after(offline.close);
  assert.deepEqual((await offline('open', saved)).steps, saved.steps);
  const handoff = offline.handoff(saved.key);
  assert.equal(handoff.steps[0].transition.outcome, saved.steps[0].outcome);
  const exported = await offline('export', saved);
  const { cwd, contents } = await extract(t, offline, exported);
  assert.match(readFileSync(join(cwd, 'README.txt'), 'utf8'), /menu opening, link and destination/);
  if (bag) assert.match(readFileSync(join(cwd, 'README.txt'), 'utf8'), /shopping bag address/);
  simulateDocuments(cwd, homePage, menuArticle);
  const pass = await replayExtraction(cwd);
  assert.equal(pass.unassisted.outcome, 'completed');
  assert.equal(pass.commandCount, 6);
  assert.equal(pass.requests, 2);
  assert.equal(pass.modelCalls, 0);
  for (const data of [result, saved, handoff, exported, pass]) {
    assert.equal(data.withheldXHR, 1);
    assert.equal(data.withheldBag, bag ? 1 : undefined);
    assert.doesNotMatch(JSON.stringify(data), privateMenu);
  }
  assert.doesNotMatch(contents.toString(), privateMenu);
  assert.doesNotMatch(contents.toString(), /diagnosePath|pathRule|path-diagnostic/);
  t.diagnostic('Five actions. Guest ' + result.browserMs + ' ms. Fresh ZIP ' + pass.elapsedMs + ' ms.');
  for (const [change, home, destination, sent, verified] of [
    ['missing XHR', body, article, 1, 0],
    ['changed XHR', homePage.replace('language=', 'region='), menuArticle, 1, 0],
    ['changed path category', bag ? menuStart : bagStart, menuArticle, 1, 0],
    ['different request type', body + '<script>fetch("' + address + '").catch(()=>{})</script>', article, 1, 0],
    ['already open', alreadyOpen + menuLoad(address), article, 1, 0],
    ['inert opener', homePage.replace('onfocus', 'onclick'), menuArticle, 1, 0],
    ['section moved', homePage.replace('Coast', 'Valley'), menuArticle, 1, 0],
    ['wrong link', homePage.replace('/article', '/other-route'), menuArticle, 1, 1],
    ['wrong heading', homePage, article.replace('Sea birds', 'Other birds'), 2, 1],
    ['misplaced heading', homePage, article.replace('<h1>Sea birds</h1>', '<nav><h1>Sea birds</h1></nav>'), 2, 1],
    ['banner heading', homePage, article.replace('<h1>Sea birds</h1>', '<header><h1>Sea birds</h1></header>'), 2, 1],
    ['later request', homePage, article + menuLoad(address), 2, 1],
    ['request during focus', homePage.replace('topics.hidden=false', "topics.hidden=false;fetch('/later?scope=2')"), menuArticle, 1, 0],
    ['broken final checkbox', homePage, article.replace('type="checkbox"', 'checked type="checkbox"'), 2, 4],
  ]) {
    const copy = await extract(t, offline, await offline('export', saved));
    assert(copy.contents.equals(contents));
    simulateDocuments(copy.cwd, home, destination);
    await assert.rejects(replayExtraction(copy.cwd), { code: 1, stdout: /^indeterminate / }, change);
    const runs = join(copy.cwd, 'runs');
    const log = JSON.parse(readFileSync(join(runs, readdirSync(runs).find(name => name.endsWith('.json')))));
    assert.equal(log.scriptSha256, pass.scriptSha256, change);
    assert.equal(log.requests, sent, change);
    assert.equal(log.unassisted.confirmed.length, verified, change);
    assert.equal(log.modelCalls, 0);
    assert.doesNotMatch(JSON.stringify(log), privateMenu);
    assert.doesNotMatch(JSON.stringify(log), /shoppingBag|pathRule/);
  }
});

test('menu evidence preserves hover and disclosure and never treats a navigation link as an opener click', async t => {
  const { net, explore } = setup(t);
  for (const [input, verb, html] of [
    ['hover', 'Hover over', body.replace('onfocus', 'onmouseenter')],
    ['click', 'Expand', body.replace('onfocus="', 'aria-expanded="false" onclick="this.ariaExpanded=\'true\';')],
    ['focus', 'Focus on', body.replace('<button type="button"', '<a href="/hub"').replace('</button>', '</a>')],
  ]) {
    net.body = html + menuLoad();
    net.requests.length = 0;
    const result = await explore(menuOnly.replace('Focus on', verb));
    assert.equal(result.status, 'complete', result.reason);
    assert(result.approve);
    assert.equal(result.confirmed[0].input, input);
    assert.deepEqual(net.requests, ['/', '/article']);
  }
  net.requests.length = 0;
  const result = await explore(menuOnly.replace('Focus on', 'Activate'));
  assert.equal(result.reason, 'menuStart');
  assert.deepEqual(net.requests, ['/']);
});

test('a denied setup XHR cannot be excused by an unrelated, ambiguous or contradictory menu', async t => {
  const { net, app, explore } = setup(t);
  const outside = body.replace('<section', '</nav><section').replace('</section></nav>', '</section>');
  for (const [name, html, commands] of [
    ['already exposed', alreadyOpen, 1],
    ['duplicate navigation', body.replace('</header>', '<nav aria-label="Primary"><a href="/a">Other</a></nav></header>'), 1],
    ['wrong disclosure state', body.replace('onfocus', 'aria-expanded="false" onfocus'), 2],
    ['wrong controller', body.replace('onfocus', 'aria-controls="missing" onfocus'), 2],
    ['whole navigation', body.replace('<nav ', '<nav id="all" ').replace('onfocus', 'aria-controls="all" onfocus'), 2],
    ['different section', body.replace('Coast', 'Valley'), 2],
    ['missing link', body.replace('Sea birds', 'Foxes'), 2],
    ['duplicate link', body.replace('</section>', '<a href="/different">Sea birds</a></section>'), 2],
    ['separate navigation', body.replace('<section', '</nav><nav aria-label="Other"><section'), 2],
    ['outside navigation', outside, 2],
    ['hidden in plain sight', body.replace('<section', '<section style="opacity:0"'), 2],
    ['script error', body + '<script>throw Error("private-marker")</script>', 1],
    ['second setup XHR', body + menuLoad('/other?value=private-marker').replaceAll('request', 'other'), 1],
    ['request during focus', body.replace('topics.hidden=false', 'topics.hidden=false;fetch(\'/later?scope=2\')'), 2],
  ]) {
    net.requests.length = 0;
    net.body = html + menuLoad();
    const result = await explore(menuOnly);
    assert.equal(result.status, 'interrupted', name);
    assert(!result.approve);
    assert.equal(result.commands, commands, name);
    assert.deepEqual(net.requests, ['/'], name);
    assert.doesNotMatch(JSON.stringify(result), privateMenu);
  }
  assert.deepEqual((await app('home')).saved, []);
});

for (const address of [menuAddress, bagAddress]) test('blocked setup rules stay scoped through cancellation for ' +
  (address === bagAddress ? 'a shopping bag' : 'an ordinary request'), async t => {
  const { net, app, preview, allow, explore } = setup(t);
  net.body = body + menuLoad(address);
  await assert.rejects(app('explorepreview', { url: start, brief: menuOnly, xhrPolicy: 2 }));
  for (const text of [menuOnly.replace(' in the top nav', ''), menuOnly.replace(' under Coast', ''),
    'Focus on Field notes in the top nav', 'Open Other\n' + menuOnly]) {
    const result = await explore(text);
    assert.equal(result.reason, 'boundary', text);
    assert.equal(result.resource, 'xhr');
    assert.equal(result.commands, 1);
    assert(!result.approve);
  }
  net.body = body + menuLoad('/account?view=private-marker');
  const denied = await explore(menuOnly);
  assert.equal(denied.reason, 'boundary');
  assert.equal(denied.boundary, 'path');
  assert.equal(denied.commands, 1);
  assert(!denied.approve);
  assert.doesNotMatch(JSON.stringify(denied), privateMenu);
  assert(net.requests.every(request => request === '/'));
  net.body = body + menuLoad(address);
  const choice = await preview();
  const controller = new AbortController();
  const pending = Promise.withResolvers();
  net.body += '<script src="/defer.js"></script>';
  net.onRequest = () => { if (net.requests.at(-1) === '/defer.js') net.hold = pending.resolve; };
  const visit = allow(choice, controller.signal);
  await Promise.race([pending.promise, visit.then(() => assert.fail('Visit ended early'))]);
  controller.abort();
  assert.equal((await visit).reason, 'cancelled');
  await assert.rejects(allow(choice));
  assert.deepEqual((await app('home')).saved, []);
});

test('other denied setup fetches do not excuse an incorrect menu destination', async t => {
  const { net, explore } = setup(t);
  net.body = body + menuLoad() + `<script>
    fetch('/first?scope=1').catch(() => {});
    fetch('/second?scope=2').catch(() => {});
  </script>`;
  const result = await explore(menuOnly);
  assert.equal(result.status, 'complete', result.reason);
  assert.equal(result.withheldFetches, 3);
  assert.equal(result.withheldXHR, 1);
  net.article = '<header><h1>Sea birds</h1></header>';
  const rejected = await explore(menuOnly);
  assert.equal(rejected.reason, 'menuArrival');
  assert.equal(rejected.confirmed.length, 1);
  assert(!rejected.approve);
  assert.deepEqual(net.requests, ['/', '/article', '/', '/article']);
});

test('the first path stop reports only the failed check and request type, never the address', async t => {
  const { app, net, root, preview, allow } = setup(t);
  const fetch = path => '<script>fetch("' + path + '").catch(()=>{})</script>';
  const script = path => '<script src="' + path + '"></script>';
  const style = path => '<link rel="stylesheet" href="' + path + '">';
  for (const [html, resource, rule] of [
    [menuLoad('/private-marker/basket/info?view=hidden-marker'), 'xhr', 'shoppingBag'],
    [menuLoad('/private-marker/a-BAG.info?view=hidden-marker'), 'xhr', 'shoppingBag'],
    [fetch('/private-marker/Cart-summary?x=hidden-marker'), 'fetch', 'shoppingBag'],
    [menuLoad('/private-marker/account?x=hidden-marker'), 'xhr', 'accountAccess'],
    [fetch('/private-marker/submit?x=hidden-marker'), 'fetch', 'consequential'],
    [menuLoad('/private-marker/session?x=hidden-marker'), 'xhr', 'publicAddress'],
    [fetch('/private-marker//assets?x=hidden-marker'), 'fetch', 'publicAddress'],
    [script('/private-marker/login.js'), 'script', 'publicAddress'],
    [script('/private-marker/subscribe.js'), 'script', 'consequential'],
    [style('/private-marker/checkout.css'), 'stylesheet', 'guestAction'],
    [style('/private-marker/cart?x=hidden-marker'), 'stylesheet', 'shoppingBag'],
    [style('/private-marker/logout?x=hidden-marker'), 'stylesheet', 'publicAddress'],
  ]) {
    net.body = body + html;
    net.requests.length = net.lookups.length = 0;
    // Single-filter XHR handling can never grant the menu-only exception.
    const choice = await preview('Filter by Mud flats');
    const result = await allow(choice);
    assert.equal(result.reason, 'boundary', html);
    assert.equal(result.boundary, 'path', html);
    assert.equal(result.resource, resource, html);
    assert.equal(result.pathRule, rule, html);
    assert.equal(result.blockedRequests, 1);
    assert.equal(result.commands, 1);
    assert.deepEqual(result.confirmed, []);
    assert(!result.approve);
    assert.deepEqual(net.requests, ['/']);
    assert.equal(net.lookups.length, 2);
    await assert.rejects(allow(choice));
    assert.doesNotMatch(JSON.stringify(result), /private-marker|hidden-marker|basket|Cart-summary/);
  }
  assert.deepEqual((await app('home')).saved, []);
  for (const file of readdirSync(root, { recursive: true }).filter(name => name.endsWith('.json'))) {
    assert.doesNotMatch(readFileSync(join(root, file), 'utf8'), /private-marker|hidden-marker|basket|Cart-summary/);
  }
});

test('a protected setup request leaves no guest state or diagnostic on the next visit', async t => {
  const { net, explore } = setup(t);
  net.body = body + `<script>
    sessionStorage.setItem('private-marker','first');
    localStorage.setItem('private-marker','first');
    document.cookie = 'private-marker=first';
  </script>` + menuLoad('/bag?view=hidden-marker');
  const first = await explore('Filter by Mud flats');
  assert.equal(first.pathRule, 'shoppingBag');
  assert.deepEqual(net.requests, ['/']);
  // A similar word in the path and protected words in the query alone
  // do not make this second, locally withheld request a protected action.
  net.body = menuStart.replace(menuAddress, '/baggage?view=cart');
  net.article = menuArticle;
  const second = await explore();
  assert.equal(second.status, 'complete', second.reason);
  assert.equal(second.withheldXHR, 1);
  assert.equal(second.withheldBag, undefined);
  assert.equal(second.pathRule, undefined);
  assert.equal(second.boundary, undefined);
  assert.deepEqual(net.requests, ['/', '/', '/article']);
});

test('a menu can survive a locally blocked shopping bag XHR without sharing storage or granting bag access', async t => {
  const { net, app, preview, allow, explore } = setup(t);
  Object.assign(net, { body: bagStart, article: menuArticle });
  const visit = await preview();
  assert.deepEqual(net.lookups, []);
  const result = await allow(visit);
  assert.equal(result.status, 'complete', result.pathRule ?? result.reason);
  assert.equal(result.withheldBag, 1);
  assert.equal(result.withheldXHR, 1);
  assert.equal(result.withheldFetches, 1);
  assert.equal(result.commands, 6);
  assert.deepEqual(result.confirmed[0].menu, { section: 'Coast', link: 'Sea birds' });
  assert.deepEqual(result.confirmed.map(s => s.check), ['focus', 'destination', 'disclosure', 'disclosure', 'checked']);
  assert.deepEqual(net.requests, ['/', '/article']);
  assert.equal(net.lookups.length, 3);
  await assert.rejects(allow(visit));
  const next = await explore(menuOnly);
  assert.equal(next.status, 'complete', next.reason);
  assert.equal(next.withheldBag, 1);
  assert.deepEqual(net.requests, ['/', '/article', '/', '/article']);
  assert.deepEqual((await app('home')).saved, []);
  assert.doesNotMatch(JSON.stringify(result), privateMenu);
});

test('a denied bag XHR never authorizes a bag action, mixed protected path or a second request', async t => {
  const { app, net, explore, preview } = setup(t);
  await assert.rejects(app('explorepreview', { url: start, brief: menuOnly, xhrPolicy: 3 }));
  await assert.rejects(app('explorepreview', { url: start, brief: menuOnly, withheldBag: 1 }));
  assert.equal((await preview(menuOnly.replace('Field notes', 'Shopping bag'))).problem, 'permission');
  assert.equal((await preview(brief + ', open the cart')).problem, 'permission');
  assert.deepEqual(net.lookups, []);
  const script = menuLoad(bagAddress);
  for (const [name, html] of [
    ['fetch', '<script>fetch("' + bagAddress + '").catch(()=>{})</script>'],
    ['different origin', menuLoad('https://other.example.org' + bagAddress)],
    ['without query', menuLoad('/bag')],
    ['post', script.replace('GET', 'POST')],
    ['credential', script.replace('request.send()', "request.setRequestHeader('Authorization','private-marker');request.send()")],
    ['repeat', script + script.replaceAll('request', 'other')],
    ['next XHR', script + menuLoad().replaceAll('request', 'other')],
    ['script error', script + '<script>throw Error("private-marker")</script>'],
    ...['account', 'checkout', 'billing', 'submit', 'remove', 'add', 'update', 'clear', 'cart', 'login']
      .map(word => [word, menuLoad('/shop/bag/' + word + '?view=private-marker')]),
  ]) {
    net.body = body + html;
    net.requests.length = 0;
    const result = await explore(menuOnly);
    assert.equal(result.reason, 'boundary', name);
    assert.equal(result.commands, 1, name);
    assert(!result.approve);
    assert.deepEqual(net.requests, ['/'], name);
    assert.doesNotMatch(JSON.stringify(result), privateMenu);
  }
  for (const [home, text] of [
    [body.replace('/article', '/shop/cart'), menuOnly],
    [body.replace('Coast', 'Basket'), menuOnly.replace('Coast', 'Basket')],
    [body.replace('Primary', 'Shopping bag'), menuOnly],
  ]) {
    net.requests.length = 0;
    net.body = home + script;
    const stop = await explore(text);
    assert.equal(stop.reason, 'permission');
    assert.equal(stop.withheldBag, 1);
    assert(!stop.approve);
    assert.deepEqual(net.requests, ['/']);
  }
  assert.deepEqual((await app('home')).saved, []);
});

test('a blocked bag request still needs the exact menu, link, destination and remaining actions', async t => {
  const { net, app, explore } = setup(t);
  const other = '<script>fetch("/first?x=1").catch(()=>{});fetch("/second?x=2").catch(()=>{})</script>';
  for (const [name, home, destination, sent] of [
    ['already open', alreadyOpen, article, 1],
    ['no menu', body.replace('onfocus', 'onclick'), article, 1],
    ['different section', body.replace('Coast', 'Glacier'), article, 1],
    ['ambiguous link', body.replace('</section>', '<a href="/other">Sea birds</a></section>'), article, 1],
    ['wrong arrival', body, article.replace('Sea birds', 'Other birds'), 2],
    ['heading in banner', body, '<header><h1>Sea birds</h1></header>', 2],
    ['broken checkbox', body, article.replace('type="checkbox"', 'checked type="checkbox"'), 2],
    ['request on arrival', body, article + menuLoad(bagAddress), 2],
  ]) {
    net.requests.length = 0;
    net.body = home + other + menuLoad(bagAddress);
    net.article = destination;
    const result = await explore();
    assert.equal(result.status, 'interrupted', name);
    assert.equal(result.withheldBag, 1, name);
    assert.equal(result.withheldFetches, 3, name);
    assert(!result.approve);
    assert.deepEqual(net.requests, ['/', '/article'].slice(0, sent), name);
  }
  assert.deepEqual((await app('home')).saved, []);
});

const protectedMenu = body.replace('<button type="button"', '<a href="/buy-guides" onclick="return false"')
  .replace('</button>', '</a>');

function protectedHome(input) {
  const movement = input === 'focus' ? 'onfocus' : 'onmouseenter';
  // The opener only works in a clean context. Arrival needs state set in this same visit.
  return protectedMenu.replace('onfocus', movement) + menuLoad(bagAddress).replace('request.send()', `
    if (localStorage.length || sessionStorage.length || document.cookie) document.querySelector('nav').remove();
    localStorage.setItem('private-state', 'local-marker');
    sessionStorage.setItem('private-state', 'session-marker');
    request.send()`);
}

for (const input of ['focus', 'hover']) test(input + ' on a protected destination keeps the link closed through ZIP replay', async t => {
  const { app, net, root, explore } = setup(t);
  const text = input === 'focus' ? brief : brief.replace('focus on', 'hover over');
  const home = protectedHome(input);
  Object.assign(net, { body: home, article: menuArticle });
  const result = await explore(text);
  assert.equal(result.status, 'complete', result.reason);
  assert.equal(result.withheldBag, 1);
  assert.deepEqual(result.confirmed.map(step => step.input), [input, 'click', 'click', 'click', 'check']);
  assert.equal(result.confirmed[0].anchor, start + 'buy-guides');
  assert.equal(result.confirmed[0].url, undefined);
  assert.deepEqual(net.requests, ['/', '/article']);
  const saved = await app('approve', { token: result.approve });
  assert.match(saved.steps[0].outcome, /link stays unopened.*Coast.*Sea birds/);
  assert.doesNotMatch(JSON.stringify(app.handoff(saved.key)), /buy-guides/);
  const { plan } = JSON.parse(readFileSync(join(root, readdirSync(root).find(f => f.startsWith('d-')))));
  for (const change of [{ protectedAnchor: undefined }, { anchor: start + 'hub' }, { input: 'click' },
    { url: start + 'article' }, { anchor: 'https://else.example.org/buy' }, { check: 'destination' }]) {
    const copy = structuredClone(plan);
    Object.assign(copy.steps[0], change);
    assert.throws(() => render(copy));
  }
  const { cwd, contents } = await extract(t, app, await app('export', saved));
  simulateDocuments(cwd, home, menuArticle);
  const pass = await replayExtraction(cwd);
  assert.equal(pass.unassisted.outcome, 'completed');
  assert.equal(pass.commandCount, 6);
  assert.equal(pass.requests, 2);
  assert.equal(pass.modelCalls, 0);
  assert.equal(pass.withheldBag, 1);
  assert.doesNotMatch(contents.toString(), privateMenu);
  t.diagnostic(input + ' guest ' + result.browserMs + ' ms. Fresh ZIP ' + pass.elapsedMs + ' ms.');

  for (const [name, changed] of [
    ['changed address', home.replace('/buy-guides', '/buy-other')],
    ['changed while pointing', home.replace('topics.hidden=false', "topics.hidden=false;this.target='_blank'")],
    ['scripted activation', home.replace('topics.hidden=false', 'topics.hidden=false;this.click()')],
    ['early navigation', home.replace('topics.hidden=false', "topics.hidden=false;location.href='/article'")],
    ['unexpected resource', home.replace('topics.hidden=false',
      "topics.hidden=false;document.head.append(Object.assign(document.createElement('script'),{src:'/extra.js'}))")],
  ]) {
    const copy = await extract(t, app, await app('export', saved));
    assert(copy.contents.equals(contents));
    simulateDocuments(copy.cwd, changed, menuArticle);
    await assert.rejects(replayExtraction(copy.cwd), { code: 1, stdout: /^indeterminate / }, name);
    const runs = join(copy.cwd, 'runs');
    const log = JSON.parse(readFileSync(join(runs, readdirSync(runs).find(f => f.endsWith('.json')))));
    assert.equal(log.scriptSha256, pass.scriptSha256, name);
    assert.equal(log.requests, 1, name);
    assert.deepEqual(log.unassisted.confirmed, [], name);
  }
});

test('focus on a protected destination works without a setup denial and cannot turn into activation', async t => {
  const { net, explore, app } = setup(t);
  net.body = protectedMenu;
  const focus = 'Focus on Field notes in the top nav';
  const result = await explore(focus);
  assert.equal(result.status, 'complete', result.reason);
  assert.equal(result.withheldBag, undefined);
  const saved = await app('approve', { token: result.approve });
  const { cwd } = await extract(t, app, await app('export', saved));
  simulateDocuments(cwd, protectedMenu, '');
  const pass = await replayExtraction(cwd);
  assert.equal(pass.unassisted.outcome, 'completed');
  assert.equal(pass.requests, 1);
  const stop = await explore(focus + '\nFollow Field notes in the top nav');
  assert.equal(stop.reason, 'permission');
  assert.deepEqual(stop.confirmed.map(s => s.input), ['focus']);
  assert(!stop.approve);
  assert.deepEqual(net.requests, ['/', '/']);
});

test('a protected destination stays blocked while only the next verified page can load its assets', async t => {
  const { net, explore } = setup(t);
  net.body = protectedMenu;
  net.article = '<script src="/article.js"></script>' + article;
  net.scripts = { '/article.js': { body: 'void 0', headers: { 'content-type': 'text/javascript' } } };
  const result = await explore(menuOnly);
  assert.equal(result.status, 'complete', result.reason);
  assert.deepEqual(net.requests, ['/', '/article', '/article.js']);
});

test('a protected destination gives no authority to follow, substitute or trigger another action', async t => {
  const { app, net, explore } = setup(t);
  for (const [name, html, task = menuOnly] of [
    ['activate', protectedMenu, 'Follow Field notes in the top nav'],
    ['protected section', protectedMenu.replace('Primary', 'Basket')],
    ['another site', protectedMenu.replace('/buy-guides', 'https://else.example.org/buy-guides')],
    ['private address', protectedMenu.replace('/buy-guides', '/login/buy-guides')],
    ['download', protectedMenu.replace('href=', 'download href=')],
    ['popup', protectedMenu.replace('href=', 'target="_blank" href=')],
    ['ping', protectedMenu.replace('href=', 'ping="/other" href=')],
    ...["this.click()", "location.href=this.href", "history.pushState({},'', '/other')",
      "this.dispatchEvent(new MouseEvent('click',{cancelable:true}))", "this.download='data'",
      "this.replaceWith(this.cloneNode(true))", "this.ping='/other'",
      "this.dispatchEvent(new MouseEvent('auxclick'))", "fetch('/order',{method:'POST'})",
      "document.querySelector('footer a').click()", "this.href='/buy-other'", "this.blur()"]
      .map(code => [code, protectedMenu.replace('topics.hidden=false', 'topics.hidden=false;' + code)]),
  ]) {
    net.body = html;
    net.requests.length = 0;
    const result = await explore(task);
    assert.equal(result.status, 'interrupted', name);
    assert.deepEqual(result.confirmed, [], name);
    assert(!result.approve);
    assert.deepEqual(net.requests, ['/'], name);
  }
  assert.deepEqual((await app('home')).saved, []);
});

// The menu changes after a single interaction. A second movement or any
// activation would stop the guest instead of helping the fixture succeed.
const delayed = (home, change = 'topics.hidden=false', delay = 500) => home.replace('topics.hidden=false',
  "if (this.dataset.used) this.click();this.dataset.used='yes';setTimeout(()=>{" + change + "}," + delay + ")");

for (const input of ['focus', 'hover']) test('delayed menu after ' + input + ' keeps the first read and repeats the proof in a fresh ZIP', async t => {
  const { app, root, net, explore } = setup(t);
  const home = protectedHome(input);
  const text = input === 'focus' ? brief : brief.replace('focus on', 'hover over');
  Object.assign(net, { body: delayed(home), article: menuArticle });
  const result = await explore(text);
  assert.equal(result.status, 'complete', result.reason);
  assert.equal(result.withheldBag, 1);
  assert.equal(result.commands, 6);
  assert.equal(result.confirmed[0].input, input);
  assert.deepEqual(net.requests, ['/', '/article']);
  const receipt = join(root, 'exploration-' + result.id, 'step-1-after.json');
  const { transition, observation } = JSON.parse(readFileSync(receipt));
  assert.deepEqual(transition.menuOpening, { sections: 0, links: 0, result: 'delayed' });
  assert.equal(observation.verified, input);
  assert.deepEqual(observation.menu, { section: 'Coast', link: 'Sea birds' });
  const saved = await app('approve', { token: result.approve });
  const offline = workspace(root);
  t.after(offline.close);
  assert.deepEqual((await offline('open', saved)).steps, saved.steps);
  assert.doesNotMatch(JSON.stringify(offline.handoff(saved.key)), /menuOpening|menuWait|private-marker/);
  const { plan } = JSON.parse(readFileSync(join(root, readdirSync(root).find(f => f.startsWith('d-')))));
  assert.equal(plan.menuWait, 'after-denial');
  for (const value of [undefined, true, 2, 30000, 'ordinary']) assert.throws(() => render({ ...plan, menuWait: value }));
  const ordinary = structuredClone(plan);
  delete ordinary.steps[0].menu;
  assert.throws(() => render(ordinary));
  let digest;
  for (const [label, html] of [['immediate', home], ['delayed', delayed(home, undefined, 650)]]) {
    const { cwd, contents } = await extract(t, offline, await offline('export', saved));
    assert.doesNotMatch(contents.toString(), privateMenu);
    assert.match(readFileSync(join(cwd, 'README.txt'), 'utf8'), /up to three seconds/);
    simulateDocuments(cwd, html, menuArticle);
    const log = await replayExtraction(cwd);
    digest ??= log.scriptSha256;
    assert.equal(log.scriptSha256, digest);
    assert.equal(log.menuOpening.result, label);
    assert.equal(log.unassisted.outcome, 'completed');
    assert.equal(log.commandCount, 6);
    assert.equal(log.requests, 2);
    assert.equal(log.withheldBag, 1);
    assert.equal(log.modelCalls, 0);
    t.diagnostic(input + ' guest ' + result.browserMs + ' ms. ' + label + ' ZIP ' + log.elapsedMs + ' ms.');
  }
});

test('delayed menu stops on missing, ambiguous, changed or out-of-scope openings in both guests', async t => {
  const { app, root, net, explore } = setup(t);
  const home = protectedHome('focus');
  Object.assign(net, { body: home, article: menuArticle });
  const saved = await app('approve', { token: (await explore(menuOnly)).approve });
  const partial = home.replace('href="/article"', 'hidden href="/article"');
  // The first panel vanishes. A later, identical replacement must not take its place.
  const replacement = partial.replace('topics.hidden=false', `topics.hidden=false;
    setTimeout(()=>{topics.hidden=true},200);
    setTimeout(()=>{const copy=topics.cloneNode(true);copy.hidden=false;
      copy.querySelector('a').hidden=false;topics.replaceWith(copy)},600)`);
  for (const [name, html, reason, initialSections = 0] of [
    ['missing', home.replace('onfocus', 'onmouseenter'), 'menuMissing'],
    ['too late', delayed(home, undefined, 4500), 'menuMissing'],
    ['unstable', delayed(home + '<style>@keyframes drift {to {transform:translateX(1000px)}}' +
      '#topics {animation:drift 5s linear infinite}</style>'), 'menuLate'],
    ['replaced panel', replacement, 'menuChanged', 1],
    ['replaced opener', delayed(home, `const copy=this.cloneNode(true);copy.removeAttribute('onfocus');
      this.replaceWith(copy);copy.focus();topics.hidden=false`), 'menuChanged'],
    ['ambiguous', delayed(home.replace('</section>', '<a href="/other">Sea birds</a></section>')), 'menuAmbiguous'],
    ['wrong scope', delayed(home.replace('</section>', '')
      .replace('<a href="/article"', '</section><div hidden id="other"><a href="/article"')
      .replace('</nav>', '</div></nav>'), 'topics.hidden=other.hidden=false'), 'menuOpen'],
    ['request', delayed(home, "fetch('/later?extra=1')"), 'boundary'],
    ['activation', delayed(home, 'this.click()'), 'boundary'],
    ['early navigation', delayed(home, "location.href='/article'"), 'boundary'],
  ]) {
    net.body = html;
    net.requests.length = 0;
    const result = await explore(menuOnly);
    assert.equal(result.reason, reason, name);
    assert.equal(result.commands, 2, name);
    assert.deepEqual(result.confirmed, [], name);
    assert.equal(result.withheldBag, 1, name);
    assert(!result.approve);
    assert.deepEqual(net.requests, ['/'], name);
    const receipt = join(root, 'exploration-' + result.id, 'step-1-after.json');
    const { transition } = JSON.parse(readFileSync(receipt));
    assert.equal(transition.menuOpening.sections, initialSections, name);
    assert.equal(transition.menuOpening.links, 0, name);
    assert.doesNotMatch(JSON.stringify(transition), privateMenu);

    const { cwd } = await extract(t, app, await app('export', saved));
    simulateDocuments(cwd, html, menuArticle);
    await assert.rejects(replayExtraction(cwd), { code: 1, stdout: /^indeterminate / }, name);
    const runs = join(cwd, 'runs');
    const log = JSON.parse(readFileSync(join(runs, readdirSync(runs).find(f => f.endsWith('.json')))));
    assert.equal(log.requests, 1, name);
    assert.equal(log.commandCount, 2, name);
    assert.deepEqual(log.unassisted.confirmed, [], name);
    assert.equal(log.menuOpening.sections, initialSections, name);
    if (!['boundary', 'menuOpen'].includes(reason)) assert.equal(log.menuOpening.result, reason, name);
    assert.doesNotMatch(JSON.stringify(log), privateMenu);
  }
  assert.equal((await app('home')).saved.length, 1);
});

test('an ordinary delayed menu needs no setup denial and keeps its own proof on replay', async t => {
  const { app, net, root, explore } = setup(t);
  net.body = delayed(protectedMenu);
  const result = await explore(menuOnly);
  assert.equal(result.status, 'complete', result.reason);
  assert.deepEqual(result.confirmed[0].menu, { section: 'Coast', link: 'Sea birds' });
  assert.equal(result.withheldXHR, undefined);
  assert.equal(result.commands, 3);
  assert.deepEqual(net.requests, ['/', '/article']);
  const saved = await app('approve', { token: result.approve });
  const { plan } = JSON.parse(readFileSync(join(root, readdirSync(root).find(f => f.startsWith('d-')))));
  assert.equal(plan.menuWait, 'ordinary');
  assert.throws(() => render({ ...plan, menuWait: 'after-denial' }));
  const { cwd } = await extract(t, app, await app('export', saved));
  simulateDocuments(cwd, delayed(protectedMenu, undefined, 650), article);
  const pass = await replayExtraction(cwd);
  assert.equal(pass.unassisted.outcome, 'completed');
  assert.equal(pass.menuOpening.result, 'delayed');
  assert.equal(pass.requests, 2);
  for (const html of [protectedMenu.replace(' hidden id="topics"', ' id="topics"'),
    protectedMenu + menuLoad(bagAddress)]) {
    const copy = await extract(t, app, await app('export', saved));
    simulateDocuments(copy.cwd, html, article);
    await assert.rejects(replayExtraction(copy.cwd), { code: 1, stdout: /^indeterminate / });
  }
});

test('an initially exposed link in another navigation cannot bypass the delayed menu check', async t => {
  const { net, explore } = setup(t);
  net.body = protectedMenu.replace('onfocus', 'onmouseenter') +
    '<nav aria-label="Secondary"><section aria-label="Coast"><a href="/article">Sea birds</a></section></nav>';
  const result = await explore(menuOnly);
  assert.equal(result.reason, 'menuMissing');
  assert.deepEqual(result.confirmed, []);
  assert(!result.approve);
  assert.deepEqual(net.requests, ['/']);
});

const headerLink = 'Go to Exhibits using the header navigation';
const exhibits = '<header><nav aria-label="Primary"><a href="/article">Exhibits</a></nav></header>';

test('guest review separates a header link from the start, including later lines and restrictions', async t => {
  const { net, preview, allow } = setup(t);
  const review = await preview('Go to ' + start + '\n' + headerLink + '\nFollow Fossils. Stop when its main heading appears. Never submit');
  assert.equal(review.problem, undefined);
  assert.deepEqual(review.remaining.map(a => [a.line, a.kind, a.name]), [[2, 'link', 'Exhibits'], [3, 'link', 'Fossils']]);
  assert.equal(review.remaining[0].navigation.area, 'header');
  assert.equal(review.remaining[1].endpoint, 'heading');
  assert.deepEqual(review.forbid, ['Submit']);
  for (const text of ['Go to Exhibits under Collections', 'Go to another.example.org', 'Go to /article', 'Go to Exhibits in navigation',
    'Follow Fossils\nGo to another.example.org', 'Go to Exhibits in the footer navigation',
    ...['another.example.org', 'https://other.example.org/', '//example.org', 'Exhibits or Maps', 'Exhibits button',
      'Exhibits by hovering', 'Account', 'Exhibits?next=1'].map(name => headerLink.replace('Exhibits', name)),
    headerLink + '. Never open Exhibits', headerLink + '\nActivate Submit']) {
    const stopped = await preview(text);
    assert.ok(stopped.problem, text);
    assert.equal((await allow(stopped)).status, 'interrupted');
  }
  assert.deepEqual(net.lookups, []);
});

test('a header link needs unique landmark evidence in exploration and fresh ZIP replay', async t => {
  const { app, net, root, explore } = setup(t);
  net.article = '<h1>Exhibits</h1>';
  const outside = '<main><nav><a href="/wrong">Exhibits</a></nav></main>';
  const duplicate = exhibits.replace('</header>', '<nav aria-label="Other"><a href="/wrong">EXHIBITS</a></nav></header>');
  for (const body of [outside, exhibits.replaceAll('nav', 'div'), duplicate, exhibits.replace('Exhibits', 'Exhibits cover'),
    exhibits.replace('/article', '/checkout'), exhibits.replace('/article', 'https://elsewhere.example.org/')]) {
    net.body = body;
    assert.equal((await explore(headerLink)).status, 'interrupted', body);
    assert.equal(net.requests.at(-1), '/');
  }
  assert.deepEqual(net.requests, Array(6).fill('/'));
  net.body = exhibits + outside;
  const result = await explore(headerLink + '. Stop when the main heading matches the link name');
  assert.equal(result.status, 'complete', JSON.stringify(result));
  assert.deepEqual(result.confirmed[0].scopePath.map(s => s.role), ['banner', 'navigation']);
  const saved = await app('approve', { token: result.approve });
  const offline = workspace(root);
  t.after(offline.close);
  const { cwd } = await extract(t, offline, await offline('export', saved));
  simulateDocuments(cwd, net.body, net.article);
  const log = await replayExtraction(cwd);
  assert.equal(log.unassisted.outcome, 'completed');
  assert.equal(log.requests, 2);
  assert.equal(log.modelCalls, 0);
  for (const body of [outside, duplicate, exhibits.replace('/article', '/wrong')]) {
    const copy = await extract(t, offline, await offline('export', saved));
    simulateDocuments(copy.cwd, body, net.article);
    await assert.rejects(replayExtraction(copy.cwd), { code: 1, stdout: /^indeterminate / });
  }
});

const sideLink = 'Activate Calendar Dialog under Widgets in the side navigation';
const calendar = '<a href="/calendar">Calendar Dialog</a>';
const trigger = '<button aria-haspopup="dialog" onclick="popup.showModal()">Calendar</button><dialog id="popup">Choose a date</dialog>';
const sidebar = inner => '<aside><nav aria-label="Guide"><div role="group" aria-label="Widgets">' +
  inner + '</div></nav></aside>';
const details = { '/calendar': { body: '<h1>Calendar Dialog</h1>' } };

test('a scoped literal link never grants a control action, scope fallback or modal permission', async t => {
  const { net, preview, allow, explore } = setup(t);
  for (const name of ['Calendar Button', 'Calendar Menu', 'Calendar Link']) {
    const visit = await preview(sideLink.replace('Calendar Dialog', name));
    assert.equal(visit.problem, undefined);
    assert.equal(visit.remaining[0].kind, 'link');
    assert.equal(visit.remaining[0].name, name);
  }
  for (const text of ['Open Calendar Dialog', 'Open “Calendar Dialog”', 'Follow “Calendar Dialog” link',
    'Open the Calendar dialog', 'Open Calendar Dialog under Widgets',
    'Open a dialog named Calendar under Widgets in the side navigation',
    sideLink.replace('Activate', 'Expand'), sideLink.replace('Activate', 'Hover over'),
    sideLink.replace('Widgets', 'Widgets or Examples'), sideLink.replace('Calendar Dialog', 'other.example.org'),
    sideLink + '\nOpen the Calendar dialog']) {
    const review = await preview(text);
    assert.ok(review.problem, text);
    assert.equal((await allow(review)).status, 'interrupted');
  }
  assert.deepEqual(net.lookups, []);
  net.scripts = details;
  for (const page of [sidebar(trigger), sidebar(calendar.replace('href', 'aria-haspopup="dialog" href')), sidebar(calendar + trigger), sidebar(calendar + '<button>Calendar Dialog</button>'),
    sidebar(calendar + '<label><input type="checkbox">Calendar</label>'),
    sidebar(calendar + '<a href="/another">Calendar</a>'),
    sidebar(calendar).replaceAll('aside', 'header'), sidebar(calendar).replaceAll('aside', 'div'),
    sidebar(calendar).replace('Widgets', 'Other'), sidebar(calendar).replaceAll('nav', 'div'),
    '<aside aria-label="Widgets"><nav>' + calendar + '</nav></aside>',
    sidebar(calendar.replace('Calendar Dialog', 'Calendar')), sidebar(calendar + calendar)]) {
    net.body = page;
    const before = net.requests.length;
    const result = await explore(sideLink);
    assert.equal(result.status, 'interrupted', page);
    assert.equal(result.approve, undefined);
    assert.deepEqual(net.requests.slice(before), ['/'], page);
  }
});

test('scoped navigation preserves literal control names, section, subsequent steps and exact arrival on replay', async t => {
  const { app, net, root, preview, allow } = setup(t);
  net.body = exhibits;
  const outside = '<footer><nav>' + calendar + trigger + '</nav></footer>';
  net.article = '<h1>Exhibits</h1>' + sidebar(calendar) + outside;
  net.scripts = details;
  const stop = 'Stop when the main heading matches the link name';
  const brief = [headerLink, sideLink, stop, 'Never submit'].join('\n');
  const visit = await preview(brief);
  assert.equal(visit.problem, undefined);
  assert.deepEqual(visit.tasks, brief.split('\n'));
  const second = visit.remaining[1];
  assert.equal(second.kind, 'link');
  assert.equal(second.name, 'Calendar Dialog');
  assert.equal(second.wording, sideLink);
  assert.deepEqual(second.navigation, { area: 'side', section: 'Widgets' });
  assert.equal(visit.stop, stop);
  assert.deepEqual(visit.forbid, ['Submit']);
  const result = await allow(visit);
  assert.equal(result.status, 'complete', JSON.stringify(result));
  assert.deepEqual(net.requests, ['/', '/article', '/calendar']);
  assert.deepEqual(result.confirmed.map(s => s.input), ['click', 'click']);
  assert.deepEqual(result.confirmed[1].scopePath.map(s => s.role), ['complementary', 'navigation', 'group']);
  const saved = await app('approve', { token: result.approve });
  const { reviewed, observations, checks, landing, key } = JSON.parse(
    readFileSync(join(root, readdirSync(root).find(f => f.startsWith('d-')))));
  for (const change of [undefined, { ...checks[1], navigation: { area: 'side', section: 'Other' } },
    { ...checks[1], scopePath: [] }, { ...checks[1], input: 'focus' }]) {
    assert.throws(() => compileInteractive(reviewed, { steps: observations, reviewKey: key }, {}, landing,
      [checks[0], change]), /Identify the named dialog/);
  }
  const offline = workspace(root);
  t.after(offline.close);
  async function runCopy(article, pages = details) {
    const { cwd } = await extract(t, offline, await offline('export', saved));
    simulateDocuments(cwd, exhibits, article, false, {}, pages);
    return replayExtraction(cwd);
  }
  const log = await runCopy(net.article);
  assert.equal(log.unassisted.outcome, 'completed');
  assert.equal(log.requests, 3);
  assert.equal(log.modelCalls, 0);
  const stopped = { code: 1, stdout: /^indeterminate / };
  for (const change of [net.article.replace('Widgets', 'Other'), net.article.replace('Guide', 'Reference'),
    net.article.replace(calendar, calendar + trigger), net.article.replaceAll('aside', 'header'),
    net.article.replace(calendar, calendar.replace('href', 'aria-haspopup="dialog" href')), net.article.replace('/calendar', '/another')]) await assert.rejects(runCopy(change), stopped);
  await assert.rejects(runCopy(net.article, { '/calendar': { body: '<h1>Calendar</h1>' } }), stopped);
});

const choose = 'Pick Compact under the Layout heading';
const selectionStop = 'Stop when Compact is selected';
const radio = '<label><input type="radio" name="mode">Compact</label>';
const density = inner => '<section aria-labelledby="layout"><h2 id="layout">Layout</h2>' + inner + '</section>';
const tabs = `<div role="tablist" aria-label="Display">
  <button type="button" role="tab" id="wide" aria-selected="true" aria-controls="full">Wide</button>
  <button type="button" role="tab" id="small" aria-selected="false" aria-controls="shorter">Compact</button></div>
  <div role="tabpanel" aria-labelledby="wide" id="full">Everything</div>
  <div role="tabpanel" aria-labelledby="small" id="shorter" hidden>Summary</div>
  <script>small.onclick=()=>{wide.ariaSelected='false';small.ariaSelected='true';full.hidden=true;shorter.hidden=false}</script>`;

test('heading choice review retains order, later steps, a named stop and every restriction', async t => {
  const { preview, allow, net } = setup(t);
  const lines = [headerLink, sideLink, 'Pick Compact view under the Calendar Dialog heading',
    'Follow Events', 'Stop when its main heading appears', 'Never submit'];
  const review = await preview(lines.join('\n'));
  assert.equal(review.problem, undefined);
  assert.deepEqual(review.tasks, lines);
  assert.deepEqual(review.remaining.map(a => a.kind), ['link', 'link', 'choice', 'link']);
  assert.equal(review.remaining[2].choiceHeading, 'Calendar Dialog');
  assert.equal(review.remaining[2].name, 'Compact view');
  assert.equal(review.remaining[3].endpoint, 'heading');
  assert.deepEqual(review.forbid, ['Submit']);
  for (const text of [choose + '\nStop when Wide is selected', choose + '\nNever choose Compact',
    choose + '\nOpen the Preview dialog', choose.replace('Layout', 'Payment'), choose.replace('Compact', 'Subscribe'),
    choose.replace('Compact', 'Compact or Wide'), choose.replace('Compact', 'Compact link'),
    choose + ' and pick Delete under the Tools heading', 'Pick Compact under the Layout heading then submit']) {
    const blocked = await preview(text);
    assert.ok(blocked.problem, text);
    assert.equal((await allow(blocked)).status, 'interrupted');
  }
  assert.deepEqual(net.lookups, []);
});

test('choices under headings stop on missing relationships, conflicting names and unsafe or unverified changes', async t => {
  const { net, explore } = setup(t);
  for (const body of [
    '<h2>Layout</h2>' + radio, density('').concat(radio), density(radio).replace('Layout', 'Other'),
    density(radio) + '<h3>Layout</h3>', density(radio).replace('aria-labelledby="layout"', 'aria-label="Layout"'),
    density('<h2>Other</h2>' + radio), density(radio + radio), density(radio + '<a href="/other">COMPACT</a>'),
    density(radio + '<button disabled>Compact</button>'), density('<button type="button">Compact</button>'),
    density('<a href="/other">Compact</a>'), density('<div role="radio" aria-checked="false">Compact</div>'),
    density('<form>' + radio + '</form>'), density(radio) + '<input type="radio" name="mode" checked>',
    density(radio.replace('name=', 'checked name=')), density(radio.replace('name=', 'disabled name=')),
    density(tabs.replace('aria-controls="shorter"', 'aria-controls="missing"')),
    density(tabs.replace('shorter.hidden=false', 'shorter.hidden=false;shorter.replaceWith(shorter.cloneNode(true))')),
    density(tabs.replace('shorter.hidden=false', 'shorter.hidden=false;layout.replaceWith(layout.cloneNode(true))')),
    density(tabs.replace('shorter.hidden=false', 'shorter.hidden=false;shorter.ariaHidden="true";decoy.hidden=false') +
      '<div role="tabpanel" id="decoy" aria-label="Compact" hidden>Different control</div>'),
    density(radio + '<div role="tree"><div role="treeitem" tabindex="0">Compact</div></div>'),
    density(tabs.replace('shorter.hidden=false', '')), density(tabs.replace("wide.ariaSelected='false';", '')),
    density(tabs.replace('role="tablist"', 'role="group"')), density(tabs.replace('shorter.hidden=false', 'shorter.hidden=false;location.href="/other"')),
  ]) {
    net.body = body;
    const before = net.requests.length;
    const result = await explore(choose);
    assert.equal(result.status, 'interrupted', body);
    assert.equal(result.approve, undefined);
    assert.deepEqual(net.requests.slice(before), ['/'], body);
  }
});

for (const [role, html] of [['tab', tabs], ['radio', radio], ['checkbox', radio.replace('radio', 'checkbox')]]) {
  test('heading-scoped ' + role + ' keeps the selection and scope through save, handoff and independent ZIP', async t => {
    const { net, app, root, explore } = setup(t);
    net.body = exhibits;
    const extra = '<section aria-labelledby="other"><h2 id="other">Other</h2><a href="/else">Compact</a></section>';
    net.article = '<h1>Exhibits</h1>' + density(html) + extra;
    const result = await explore([headerLink, choose, selectionStop, 'Never submit'].join('\n'));
    assert.equal(result.status, 'complete', JSON.stringify(result));
    assert.deepEqual(net.requests, ['/', '/article']);
    assert.deepEqual(result.confirmed.map(s => s.check), ['destination', 'selected']);
    const selection = result.confirmed[1];
    assert.equal(selection.control.role, role);
    assert.deepEqual(selection.choice, { heading: 'Layout', level: 2, depth: 1 });
    const saved = await app('approve', { token: result.approve });
    const fresh = workspace(root);
    assert.deepEqual((await fresh('open', saved)).steps, saved.steps);
    assert.deepEqual(fresh.handoff(saved.key).steps[1].choice, selection.choice);
    const runCopy = async article => {
      const { cwd } = await extract(t, fresh, await fresh('export', saved));
      simulateDocuments(cwd, exhibits, article);
      return replayExtraction(cwd);
    };
    const log = await runCopy(net.article);
    assert.equal(log.unassisted.outcome, 'completed');
    assert.equal(log.modelCalls, 0);
    assert.equal(log.commandCount, 3);
    assert.equal(log.requests, 2);
    const changed = role === 'tab'
      ? [net.article.replace('shorter.hidden=false', ''), net.article.replace('aria-controls="shorter"', 'aria-controls="full"'),
        net.article.replace('shorter.hidden=false', 'shorter.hidden=false;shorter.ariaHidden="true";decoy.hidden=false')
          .replace('</section>', '<div role="tabpanel" id="decoy" aria-label="Compact" hidden>Unrelated</div></section>')]
      : role === 'radio'
      ? [net.article.replaceAll('h2', 'h3'), net.article.replace('aria-labelledby="layout"', 'aria-label="Layout"'),
        net.article.replace(radio, radio + '<button>Compact</button>'), net.article.replace('radio', 'checkbox')]
      : [net.article.replace('name=', 'checked name=')];
    for (const page of changed) await assert.rejects(runCopy(page), { code: 1, stdout: /^indeterminate / });
  });
}

test('a heading choice between navigation and a final link never skips the last action or its check', async t => {
  const { app, net, preview, allow } = setup(t);
  const brief = [headerLink, sideLink, choose.replace('Layout', 'Calendar Dialog'), 'Follow Examples',
    'Stop when the main heading matches the link name', 'Never submit'].join('\n');
  net.body = exhibits;
  net.article = '<h1>Exhibits</h1>' + sidebar(calendar);
  const page = density(radio.replace('name=', 'onchange="examples.hidden=false" name=') +
    '<a href="/examples" id="examples" hidden>Examples</a>').replaceAll('h2', 'h1').replace('Layout', 'Calendar Dialog');
  net.scripts = { '/calendar': { body: page }, '/examples': { body: '<h1>Examples</h1>' } };
  const review = await preview(brief);
  assert.deepEqual(net.lookups, []);
  const result = await allow(review);
  assert.equal(result.status, 'complete', JSON.stringify(result));
  assert.deepEqual(result.confirmed.map(s => s.check), ['destination', 'destination', 'selected', 'destination']);
  assert.deepEqual(net.requests, ['/', '/article', '/calendar', '/examples']);
  await assert.rejects(allow(review));
  const saved = await app('approve', { token: result.approve });
  const runCopy = async scripts => {
    const { cwd } = await extract(t, app, await app('export', saved));
    simulateDocuments(cwd, exhibits, net.article, false, {}, scripts);
    return replayExtraction(cwd);
  };
  const log = await runCopy(net.scripts);
  assert.equal(log.unassisted.outcome, 'completed');
  assert.equal(log.commandCount, 5);
  assert.equal(log.modelCalls, 0);
  for (const change of [{ '/calendar': { body: page.replace('examples.hidden=false', 'examples.hidden=true') } },
    { '/examples': { body: '<h1>Wrong destination</h1>' } }]) {
    await assert.rejects(runCopy({ ...net.scripts, ...change }), { code: 1, stdout: /^indeterminate / });
  }
});

const launch = 'Activate Preview Dialog';
const modalStop = 'Stop when the dialog opens';
const modalBrief = [launch, modalStop, 'Never submit'].join('\n');
const previewModal = '<section aria-label="Reading"><button type="button" aria-haspopup="dialog" aria-controls="notes" ' +
  'onclick="notes.showModal()">Preview Dialog</button></section>' +
  '<dialog id="notes" aria-label="Reading notes"><button type="button" onclick="location.href=\'/other\'">Proceed</button></dialog>';

test('dialog launcher preserves the full label, earlier scopes, later instructions and limitations', async t => {
  const { preview, net } = setup(t);
  const lines = [headerLink, sideLink, choose, launch, 'Activate Proceed', 'Never submit'];
  const review = await preview(lines.join('\n'));
  assert.deepEqual(review.tasks, lines);
  assert.deepEqual(review.remaining.map(i => i.kind), ['link', 'link', 'choice', 'launcher', 'dialogAction']);
  assert.equal(review.remaining[3].name, 'Preview Dialog');
  assert.equal(review.remaining[4].name, 'Proceed');
  assert.equal(review.problem, undefined);
  assert.equal(review.remaining[3].nativeFrom, 2);
  assert.deepEqual(review.forbid, ['Submit']);
  const good = await preview(modalBrief);
  assert.equal(good.problem, undefined);
  assert.equal(good.stop, modalStop);
  for (const text of ['Open the Preview dialog', 'Open Preview Dialog', 'Activate Preview or Edit Dialog',
    'Activate Preview Dialog under Layout', 'Activate Delete Dialog', 'Activate Payment Dialog', launch + '\nActivate Confirm',
    launch + '\nNever activate Preview Dialog', launch + '\nStop when the dialog closes']) {
    assert.ok((await preview(text)).problem, text);
  }
  assert.deepEqual(net.lookups, []);
});

test('dialog launcher verifies the named modal and focus again in a fresh ZIP', async t => {
  const { net, app, root, preview, allow } = setup(t);
  net.body = exhibits;
  net.article = '<h1>Exhibits</h1>' + previewModal;
  const review = await preview(headerLink + '\n' + modalBrief);
  const result = await allow(review);
  assert.equal(result.status, 'complete', JSON.stringify(result));
  assert.deepEqual(net.requests, ['/', '/article']);
  await assert.rejects(allow(review));
  const last = result.confirmed.at(-1);
  assert.equal(last.control.name, 'Preview Dialog');
  assert.deepEqual(last.shows, { role: 'dialog', name: 'Reading notes' });
  assert.equal(last.check, 'dialog');
  const saved = await app('approve', { token: result.approve });
  const fresh = workspace(root);
  assert.deepEqual((await fresh('open', saved)).steps, saved.steps);
  assert.deepEqual(fresh.handoff(saved.key).steps.at(-1).transition.shows, last.shows);
  const { plan } = JSON.parse(readFileSync(join(root, readdirSync(root).find(f => f.startsWith('d-')))));
  assert.doesNotMatch(render(plan), /forDialog|nativeDialogs|nativeFrom/);
  const runCopy = async html => {
    const { cwd } = await extract(t, fresh, await fresh('export', saved));
    simulateDocuments(cwd, exhibits, html);
    return replayExtraction(cwd);
  };
  const log = await runCopy(net.article);
  assert.equal(log.unassisted.outcome, 'completed');
  assert.equal(log.modelCalls, 0);
  assert.equal(log.requests, 2);
  for (const changed of [net.article.replace('Reading notes', 'Different notes'), net.article.replace('"Reading"', '"Other"'),
    net.article.replace('notes.showModal()', 'notes.showModal();document.activeElement.blur()'),
    net.article.replace('aria-controls="notes"', 'aria-controls="missing"'),
    net.article + '<button>Preview</button>', net.article.replace('notes.showModal()', 'notes.show()')]) {
    await assert.rejects(runCopy(changed), { code: 1, stdout: /^indeterminate / });
  }
});

test('dialog launcher stops on conflicting controls, broken ownership, missing focus and unexpected effects', async t => {
  const { net, explore } = setup(t);
  for (const html of [
    previewModal + '<button>Preview</button>', previewModal + '<a href="/other">Preview Dialog</a>',
    previewModal + '<input type="radio" aria-label="Preview Dialog">', previewModal.repeat(2),
    previewModal + '<div id="notes"></div>', previewModal.replace('type="button"', 'type="submit"'),
    previewModal.replace('type="button"', 'disabled type="button"'),
    previewModal.replace('aria-controls="notes"', 'aria-controls="missing"'),
    previewModal.replace('aria-haspopup="dialog"', 'aria-haspopup="menu"'),
    previewModal.replace('aria-label="Reading"', 'aria-label="Billing"'),
    previewModal.replace('aria-label="Reading notes"', ''), previewModal.replace('aria-label="Reading notes"', 'open aria-label="Reading notes"'),
    previewModal.replace('notes.showModal()', ''), previewModal.replace('notes.showModal()', 'notes.show()'),
    previewModal.replace('notes.showModal()', 'notes.showModal();this.remove()'),
    previewModal.replace('notes.showModal()', 'notes.replaceWith(notes.cloneNode(true));notes.showModal()'),
    previewModal.replace('notes.showModal()', 'notes.showModal();document.activeElement.blur()'),
    previewModal.replace('notes.showModal()', 'notes.showModal();location.href=\'/other\''),
    previewModal.replace('notes.showModal()', 'elsewhere.showModal()') + '<dialog id="elsewhere" aria-label="Reading notes"><button>Back</button></dialog>',
    '<form>' + previewModal + '</form>',
  ]) {
    net.body = html;
    const start = net.requests.length;
    const result = await explore(launch);
    assert.equal(result.status, 'interrupted', html);
    assert.equal(result.approve, undefined);
    assert.deepEqual(net.requests.slice(start), ['/'], html);
  }
});

test('dialog launcher after a heading choice verifies a related alert dialog without pressing a confirmation', async t => {
  const { app, net, explore } = setup(t);
  const opener = '<button type="button" aria-haspopup="dialog" aria-expanded="false" aria-controls="notice" ' +
    'onclick="notice.hidden=false;this.ariaExpanded=\'true\';dismiss.focus()">Preview Dialog</button>';
  const alert = '<div role="alertdialog" id="notice" aria-modal="true" aria-labelledby="message" hidden>' +
    '<h2 id="message">Read first</h2><button id="dismiss" onclick="location.href=\'/other\'">Confirm</button></div>';
  net.body = density(radio) + opener + alert;
  const result = await explore(choose + '\n' + modalBrief);
  assert.equal(result.status, 'complete', JSON.stringify(result));
  assert.deepEqual(result.confirmed.map(s => s.check), ['selected', 'dialog']);
  assert.deepEqual(result.confirmed[1].shows, { role: 'alertdialog', name: 'Read first' });
  assert.deepEqual(net.requests, ['/']);
  const saved = await app('approve', { token: result.approve });
  const runCopy = async body => {
    const { cwd } = await extract(t, app, await app('export', saved));
    simulateDocuments(cwd, body);
    return replayExtraction(cwd);
  };
  const log = await runCopy(net.body);
  assert.equal(log.unassisted.outcome, 'completed');
  assert.equal(log.commandCount, 3);
  assert.equal(log.modelCalls, 0);
  for (const html of [net.body.replace('role="alertdialog"', 'role="dialog"'), net.body.replace('dismiss.focus()', ''),
    net.body.replace('aria-modal="true"', ''), net.body.replace('Layout', 'Other')]) {
    await assert.rejects(runCopy(html), { code: 1, stdout: /^indeterminate / });
  }
});

const finalAction = 'Activate Proceed';
const closeBrief = [launch, finalAction, 'Stop when the dialog closes', 'Never submit'].join('\n');
const nativeOpener = '<button type="button" aria-haspopup="dialog" aria-controls="help" commandfor="help" command="show-modal">Preview Dialog</button>';
const nativeClose = '<button type="button" commandfor="help" command="close">Proceed</button>';
const nativeModal = nativeOpener + '<dialog id="help" aria-label="Guide notes">' + nativeClose + '</dialog>';

test('dialog action needs an exact final activation, a matching stop and unchanged restrictions', async t => {
  const { preview, net } = setup(t);
  const review = await preview(closeBrief);
  assert.equal(review.problem, undefined);
  assert.equal(review.remaining.at(-1).kind, 'dialogAction');
  assert.equal(review.stop, 'Stop when the dialog closes');
  assert.deepEqual(review.forbid, ['Submit']);
  assert.equal((await preview(launch + '\nClick Close')).problem, undefined);
  for (const bad of ['Activate Approve', 'Activate Submit', 'Activate Confirm', 'Activate Buy', 'Activate Allow cookies',
    'Activate Proceed or Back', 'Activate Proceed\nOpen Elsewhere', 'Activate Proceed\nStop when the dialog opens',
    'Activate Proceed\nNever activate Proceed', 'Activate Proceed\nStop on the results page', 'Follow Proceed link',
    'Activate Proceed then submit', 'Activate Proceed under Terms', 'Activate Proceed\nActivate Proceed']) {
    assert.ok((await preview(launch + '\n' + bad)).problem, bad);
  }
  assert.deepEqual(net.lookups, []);
});

test('dialog dismissal rechecks a five-action guest route and its focus return in a fresh ZIP', async t => {
  const { net, app, preview, allow, root } = setup(t);
  net.body = exhibits;
  net.article = '<h1>Exhibits</h1>' + sidebar(calendar);
  const page = '<h1>Calendar Dialog</h1>' + density(radio) + nativeModal + '<button type="button">Proceed</button>';
  net.scripts = { '/calendar': { body: page } };
  const review = await preview([headerLink, sideLink, choose, closeBrief].join('\n'));
  assert.deepEqual(net.lookups, []);
  const result = await allow(review);
  assert.equal(result.status, 'complete', JSON.stringify(result));
  assert.deepEqual(result.confirmed.map(s => s.check), ['destination', 'destination', 'selected', 'dialog', 'dismiss']);
  assert.deepEqual(result.confirmed.at(-1).within, { role: 'dialog', name: 'Guide notes' });
  assert.deepEqual(net.requests, ['/', '/article', '/calendar']);
  await assert.rejects(allow(review));
  const saved = await app('approve', { token: result.approve });
  const fresh = workspace(root);
  t.after(fresh.close);
  assert.deepEqual((await fresh('open', saved)).steps, saved.steps);
  assert.deepEqual(fresh.handoff(saved.key).steps.at(-1).transition.hides, result.confirmed[3].shows);
  const { plan } = JSON.parse(readFileSync(join(root, readdirSync(root).find(f => f.startsWith('d-')))));
  assert.match(render(plan), /guard\.forDialog\(/);
  for (const from of [undefined, null, true, -1, 1.5, 3]) {
    const copy = structuredClone(plan);
    copy.steps.at(-2).nativeFrom = from;
    assert.throws(() => render(copy));
  }
  async function runCopy(body) {
    const { cwd } = await extract(t, fresh, await fresh('export', saved));
    simulateDocuments(cwd, exhibits, net.article, false, {}, { '/calendar': { body } });
    return replayExtraction(cwd);
  }
  const log = await runCopy(page);
  assert.equal(log.unassisted.outcome, 'completed');
  assert.equal(log.commandCount, 6);
  assert.equal(log.requests, 3);
  assert.equal(log.modelCalls, 0);
  for (const changed of [page.replace('Guide notes', 'Other notes'), page.replace(nativeClose, ''),
    page.replace(nativeClose, nativeClose + nativeClose), page.replace('command="close"', 'command="request-close"'),
    page.replace('command="close"', 'onclick="help.close()"'), page.replace(nativeClose, '<form>' + nativeClose + '</form>'),
    page.replace(nativeClose, '<p>Delete</p>' + nativeClose), page.replace('Layout', 'Other'),
    page + '<script>document.addEventListener("click",()=>fetch("/write"))</script>']) {
    await assert.rejects(runCopy(changed), { code: 1, stdout: /^indeterminate / });
  }
});

test('dialog action stops before an unverified button even when the page calls it harmless', async t => {
  const { net, explore } = setup(t);
  for (const body of [
    previewModal, nativeModal.replace(nativeClose, '<p>Delete</p>' + nativeClose),
    nativeModal.replace(nativeClose, nativeClose.replace('button type', 'button aria-description="Grant permission" type')),
    nativeModal.replace(nativeClose, nativeClose.replace('Proceed', '<label for="extra">Proceed</label>')) +
      '<input id="extra" type="checkbox">',
    nativeModal.replace('Guide notes', 'Accept terms'), nativeModal.replace(nativeClose, 'Approve this change' + nativeClose),
    nativeModal.replace(nativeClose, '<p>Only a demo</p><form method="dialog">' + nativeClose + '</form>'),
    nativeModal.replace(nativeClose, '<a href="/other">Proceed</a>'),
    nativeModal.replace(nativeClose, '<button type="submit">Proceed</button>'),
    nativeModal.replace(nativeClose, nativeClose.repeat(2)), nativeModal.replace(nativeClose, '<button>Back</button>') + nativeClose,
    nativeModal.replace(nativeClose, '<section aria-label="More">' + nativeClose + '</section>'),
    nativeModal.replace(nativeClose, nativeClose.replace('button type', 'button value="agree" type')),
    nativeModal.replace(nativeClose, nativeClose.replace('commandfor="help"', 'commandfor="other"')),
    nativeModal.replace(nativeClose, nativeClose.replace('command="close"', 'onclick="location.href=\'/other\'"')),
    nativeModal.replace(nativeClose, nativeClose.replace('command="close"', 'command="request-close"')),
    nativeModal.replace(nativeClose, nativeClose.replace('Proceed', 'Delete').replace('<button ', '<button aria-label="Proceed" ')),
    nativeModal.replace('<dialog', '<dialog role="alertdialog"'), '<body onclick="fetch(\'/other\')">' + nativeModal,
    nativeModal + '<script src="/app.js"></script>', nativeModal + '<script>fetch("/other")</script>',
  ]) {
    net.body = body;
    const start = net.requests.length;
    const result = await explore(closeBrief);
    assert.equal(result.status, 'interrupted', body);
    assert.ok(result.commands <= 2, body);
    assert.equal(result.approve, undefined);
    assert.deepEqual(net.requests.slice(start), ['/'], body);
  }
});

test('guest response diagnostics report only the first failed rule and resource after dispatch', async t => {
  const { net, root, app, preview, allow } = setup(t);
  const secret = 'private-marker';
  const js = '/hidden-marker.js', css = '/hidden-marker.css';
  for (const [resource, responseRule, headers, status = 200, distinct] of [
    ['document', 'refresh', { refresh: secret, 'content-encoding': secret }, 403],
    ['document', 'redirectTarget', { location: start + secret }, 302],
    ['document', 'location', { location: start + secret }],
    ['document', 'accessDenied', {}, 403],
    ['document', 'notFound', {}, 404],
    ['document', 'rateLimit', {}, 429],
    ['document', 'status', {}, 503],
    ['document', 'missingType', { 'content-type': undefined }],
    ['document', 'mediaType', { 'content-type': secret }],
    ['script', 'redirectStatus', { location: start + secret }, 307],
    ['script', 'typeFields', { 'content-type': secret }, 404, [secret, secret]],
    ['script', 'mediaType', { 'content-type': 'text/javascript; charset=' + secret }],
    ['script', 'inlineParameters', { 'content-disposition': 'Inline; filename=' + secret }],
    ['stylesheet', 'dispositionFields', { 'content-type': 'text/css', 'content-disposition': 'inline' }],
    ['stylesheet', 'disposition', { 'content-disposition': 'inline-marker' }],
    ['stylesheet', 'attachmentDisposition', { 'content-disposition': 'attachment; filename=' + secret }],
    ['stylesheet', 'disposition', { 'content-disposition': secret }],
    ['stylesheet', 'encoding', { 'content-encoding': secret }],
    ['stylesheet', 'mediaType', { 'content-type': secret }],
  ]) {
    const path = { document: '/', script: js, stylesheet: css }[resource];
    net.body = body + (resource === 'script' ? '<script src="' + js + '"></script>' :
      '<link rel="stylesheet" href="' + css + '">');
    net.scripts = { [path]: { body: secret, status, headers, distinct } };
    const review = await preview();
    const result = await allow(review);
    assert.equal(result.status, 'interrupted', responseRule);
    assert.equal(result.reason, 'boundary');
    assert.equal(result.boundary, responseRule === 'redirectTarget' ? 'redirect' : 'response');
    assert.equal(result.resource, resource, responseRule);
    assert.equal(result.responseRule, responseRule);
    assert.equal(result.stylesheetStage, undefined);
    assert.equal(result.blockedRequests, 1);
    assert.equal(result.commands, 1);
    assert.equal(result.uncertain, true);
    assert.deepEqual(result.confirmed, []);
    assert.equal(result.approve, undefined);
    assert.deepEqual(net.requests.splice(0), resource === 'document' ? ['/'] : ['/', path]);
    assert.doesNotMatch(JSON.stringify(result), /hidden-marker|private-marker/);
    await assert.rejects(allow(review));
  }
  assert.deepEqual((await app('home')).saved, []);
  for (const file of readdirSync(root, { recursive: true }).filter(name => name.endsWith('.json'))) {
    assert.doesNotMatch(readFileSync(join(root, file), 'utf8'), /hidden-marker|private-marker/);
  }
});

test('guest response diagnostics stay in the failed visit and out of the next guest and independent ZIP', async t => {
  const { net, app, root, explore } = setup(t);
  const from = '<script>if(localStorage.length||sessionStorage.length||document.cookie)document.querySelector("a").remove();' +
    'localStorage.seen="yes";sessionStorage.seen="yes";document.cookie="seen=yes"</script>';
  const page = '<a href="/article">Read article</a>' + from + '<link rel="stylesheet" href="/test.css">';
  const label = 'Follow Read article';
  const style = { headers: { 'content-type': 'text/css' }, body: 'a { color: navy }' };
  const inline = { headers: { ...style.headers, 'content-disposition': 'inline' } };
  Object.assign(net, { body: page, article: '<h1>Read article</h1>', scripts: { '/test.css': inline } });
  const stopped = await explore(label);
  assert.equal(stopped.responseRule, 'dispositionFields');
  assert.equal(stopped.resource, 'stylesheet');
  assert.deepEqual(net.requests.splice(0), ['/', '/test.css']);
  net.scripts = { '/test.css': style };
  net.onRequest = () => { if (net.requests.at(-1) === '/') net.authorized = false; };
  const connection = await explore(label);
  assert.equal(connection.stylesheetStage, 'connection');
  assert.deepEqual(net.requests.splice(0), ['/']);
  net.onRequest = undefined;
  net.authorized = true;
  const result = await explore(label);
  assert.equal(result.stylesheetStage, undefined);
  assert.equal(result.status, 'complete', result.reason);
  assert.deepEqual(net.requests, ['/', '/test.css', '/article']);
  assert.equal(result.responseRule, undefined);
  assert.equal(result.resource, undefined);
  const saved = await app('approve', { token: result.approve });
  const fresh = workspace(root);
  t.after(fresh.close);
  assert.deepEqual((await fresh('open', saved)).steps, saved.steps);
  const absent = /diagnoseResponse|responseRule|response-diagnostic|inlineDisposition|resourceProgress|stylesheetStage/;
  assert.doesNotMatch(JSON.stringify(fresh.handoff(saved.key)), absent);
  async function replay(response) {
    const { cwd, contents } = await extract(t, fresh, await fresh('export', saved));
    assert.doesNotMatch(contents.toString(), absent);
    assert.doesNotMatch(readFileSync(join(cwd, 'journey.spec.mjs'), 'utf8'), absent);
    simulateDocuments(cwd, page, net.article, false, {}, { '/test.css': { ...style, ...response } });
    return replayExtraction(cwd);
  }
  const log = await replay();
  assert.equal(log.unassisted.outcome, 'completed');
  assert.equal(log.modelCalls, 0);
  assert.equal(log.requests, 3);
  assert.doesNotMatch(JSON.stringify(log), absent);
  for (const changed of [{ status: 403 }, { headers: { location: start + 'other' }, status: 302 },
    inline, inlineFile('inline', style.body), { headers: { 'content-type': 'text/plain' } }]) {
    await assert.rejects(replay(changed),
      { code: 1, stdout: /^indeterminate / });
  }
});

const namedStyle = 'inline; filename="layout.css"';
const plainStyle = '/assets/layout.css';
const plainLink = '<link rel="stylesheet" href="' + plainStyle + '">';
function inlineFile(disposition = 'inline', body = showMap, type = 'text/css') {
  return { body, headers: { 'content-type': type, 'content-disposition': disposition },
    fields: { 'content-type': [type], 'content-disposition': [disposition] } };
}

test('stylesheet stages distinguish lookup, connection, local write and response failures without retry', async t => {
  const { net, root, app, preview, allow } = setup(t);
  const failure = () => new Error('private-marker');
  for (const stage of ['lookup', 'connection', 'dispatch', 'waiting', 'reading']) {
    const path = stage === 'waiting' ? cssPath : plainStyle;
    Object.assign(net, { body: (path === cssPath ? stylesheet : plainLink) + map,
      authorized: true, onLookup: undefined, hold: undefined });
    net.onRequest = () => {
      if (net.requests.at(-1) === '/') {
        if (stage === 'lookup') net.onLookup = () => { throw failure(); };
        if (stage === 'connection') net.authorized = false;
        return;
      }
      net.hold = (req, respond) => {
        if (stage === 'reading') {
          const stream = Readable.from((async function* () { yield Buffer.from('a'); throw failure(); })());
          return respond(Object.assign(stream, { statusCode: 200, headers: { 'content-type': 'text/css' } }));
        }
        if (stage === 'waiting') req.emit('finish');
        req.emit('error', failure());
        req.emit('finish'); // Too late to turn a failed dispatch into a completed local write.
      };
    };
    const grant = await preview(checkMap);
    const result = await allow(grant);
    assert.equal(result.reason, 'boundary', stage);
    assert.equal(result.boundary, 'unverified', stage);
    assert.equal(result.resource, 'stylesheet');
    assert.equal(result.stylesheetStage, stage);
    assert.equal(result.blockedRequests, 1);
    assert.deepEqual(result.confirmed, []);
    assert.equal(result.stoppedAt.line, 1);
    assert.equal(result.approve, undefined);
    assert.doesNotMatch(JSON.stringify(result), /private-marker|layout\.css|trail-map|2\.14\.7/);
    await assert.rejects(allow(grant));
    const sent = !['lookup', 'connection'].includes(stage);
    assert.equal(result.requests, sent ? 2 : 1);
    assert.deepEqual(net.requests.splice(0), sent ? ['/', path] : ['/']);
  }
  assert.deepEqual((await app('home')).saved, []);
  for (const name of readdirSync(root, { recursive: true }).filter(f => f.endsWith('.json'))) {
    assert.doesNotMatch(readFileSync(join(root, name), 'utf8'), /private-marker|layout\.css|trail-map|2\.14\.7/);
  }
});

test('stylesheet stages distinguish verification from browser delivery for ordinary and versioned files', async t => {
  const net = transport(t.mock);
  const browser = await chromium.launch();
  t.after(() => browser.close());
  for (const [stage, path] of [['declaration', cssPath], ['verification', plainStyle],
    ['delivery', plainStyle], ['delivery', cssPath],
    ['unknown', plainStyle], [undefined, '/private-marker.js']]) {
    const js = path.endsWith('.js');
    net.body = (js ? '<script src="' + path + '"></script>' : path === cssPath ? stylesheet : plainLink) + map;
    net.scripts = { [path]: js ? { body: '', headers: { 'content-type': 'text/javascript' } } : inlineFile() };
    const page = await browser.newPage({ offline: true, serviceWorkers: 'block', acceptDownloads: false });
    const context = page.context();
    const fail = () => { throw new Error('private-marker'); };
    const parser = ['declaration', 'verification'].includes(stage) && t.mock.method(browser, 'newPage', fail);
    const register = context.route.bind(context);
    t.mock.method(context, 'route', (pattern, handler) => register(pattern, route => {
      if (route.request().resourceType() !== 'document') {
        if (stage === 'unknown') t.mock.method(route.request(), 'frame', fail);
        else if (stage === 'delivery' || js) t.mock.method(route, 'fulfill', fail);
      }
      return handler(route);
    }));
    const counts = { blockedRequests: 0 };
    const guard = await protectInteractive(page, start, counts);
    const closed = page.waitForEvent('close', { timeout: 5000 });
    await page.goto(await guard.begin()).catch(() => {});
    await closed;
    if (parser) parser.mock.restore();
    assert.throws(() => guard.confirm());
    assert.equal(counts.boundary, 'unverified', stage);
    assert.equal(counts.resource, js ? 'script' : 'stylesheet');
    assert.equal(counts.stylesheetStage, stage);
    assert.equal(counts.inlineStyles, stage === 'delivery' ? 1 : undefined);
    assert.equal(counts.blockedRequests, 1);
    assert.deepEqual(net.requests.splice(0), ['unknown', 'declaration'].includes(stage) ? ['/'] : ['/', path]);
    assert.doesNotMatch(JSON.stringify(counts), /private-marker|layout\.css|trail-map|2\.14\.7/);
  }
});

test('stylesheet stages stay with the first failed request when two sheets overlap', async t => {
  const { net, explore } = setup(t);
  net.body = plainLink + '<link rel="stylesheet" href="/other.css">' + map;
  const pending = [];
  net.onRequest = () => {
    if (net.requests.at(-1) === '/') return;
    net.hold = req => {
      pending.push(req);
      if (pending.length === 2) {
        req.emit('finish');
        pending[0].emit('error', new Error('first'));
      }
    };
  };
  const result = await explore(checkMap);
  assert.equal(pending.length, 2);
  assert.equal(result.stylesheetStage, 'dispatch');
  assert.equal(result.blockedRequests, 1);
  assert.equal(result.requests, 3);
  assert.deepEqual(result.confirmed, []);
});

test('inline stylesheet needs a declared address, unique fields and the existing response checks', async t => {
  const { net, explore } = setup(t);
  const valid = inlineFile();
  for (const [example, file] of [
    ['parameters', inlineFile('inline; filename="private-marker"')], ['attachment', inlineFile('attachment')],
    ['unknown', inlineFile('display')], ['folded', inlineFile('inline, attachment')], ['empty', inlineFile('')],
    ['quoted', inlineFile('"inline"')], ['malformed', inlineFile('inline;')], ['missing evidence', { ...valid, fields: undefined }],
    ['duplicate', { ...valid, fields: { ...valid.fields, 'content-disposition': ['inline', 'inline'] } }],
    ['conflicting', { ...valid, fields: { ...valid.fields, 'content-disposition': ['inline', 'attachment'] } }],
    ['inconsistent', { ...valid, fields: { ...valid.fields, 'content-disposition': ['attachment'] } }],
    ['duplicate type', { ...valid, fields: { ...valid.fields, 'content-type': ['text/css', 'text/html'] } }],
    ['wrong type', inlineFile('inline', showMap, 'text/html')], ['encoding', inlineFile('inline', showMap, 'text/css;charset=utf-16')],
    ['status', { ...valid, status: 403 }], ['redirect', { ...valid, status: 302, headers: { ...valid.headers, location: start + 'other' } }],
    ['refresh', { ...valid, headers: { ...valid.headers, refresh: '1' } }],
    ['compressed', { ...valid, headers: { ...valid.headers, 'content-encoding': 'gzip' } }],
    ['oversized', inlineFile('inline', ' '.repeat(2 * 1024 * 1024 + 1))],
  ]) {
    net.body = map + plainLink;
    net.scripts = { [plainStyle]: file };
    const result = await explore(checkMap);
    assert.equal(result.reason, 'boundary', example);
    if (example === 'oversized') assert.equal(result.boundary, 'size');
    else assert.equal(result.resource, 'stylesheet', example);
    if (example === 'compressed') assert.equal(result.responseRule, 'encoding');
    if (example === 'parameters') assert.equal(result.responseRule, 'inlineParameters');
    if (['duplicate', 'conflicting', 'inconsistent'].includes(example)) assert.equal(result.responseRule, 'dispositionFields');
    if (example === 'duplicate type') assert.equal(result.responseRule, 'typeFields');
    assert.equal(result.approve, undefined);
    assert.deepEqual(result.confirmed, []);
    assert.deepEqual(net.requests.splice(0), ['/', plainStyle]);
    assert.doesNotMatch(JSON.stringify(result), /private-marker/);
  }
  net.body = map + '<script>document.head.insertAdjacentHTML("beforeend", ' + JSON.stringify(plainLink) + ')</script>';
  net.scripts = { [plainStyle]: valid };
  const dynamic = await explore(checkMap);
  assert.equal(dynamic.reason, 'boundary');
  assert.equal(dynamic.boundary, 'styleSource');
  assert.deepEqual(net.requests.splice(0), ['/', plainStyle]);
  net.body = map + plainLink;
  net.scripts = { [plainStyle]: inlineFile('inline', 'label{display:none}') };
  assert.equal((await explore(checkMap)).reason, 'missing');
});

test('inline stylesheet permission cannot transfer to a document or supply a script filename', async t => {
  const { net, explore } = setup(t);
  net.scripts = { '/': inlineFile('inline', map, 'text/html') };
  const denied = await explore(checkMap);
  assert.equal(denied.responseRule, 'inlineDisposition');
  assert.deepEqual(net.requests.splice(0), ['/']);
  net.body = map + '<script src="/layout.js"></script>';
  net.scripts = { '/layout.js': inlineFile('inline; filename="layout.css"', 'void 0;', 'application/javascript') };
  assert.equal((await explore(checkMap)).responseRule, 'inlineNameMismatch');
  assert.deepEqual(net.requests, ['/', '/layout.js']);
});

test('inline stylesheet verifies the visible control, fresh isolation and independent ZIP on the right document', async t => {
  const { net, preview, allow, app, root } = setup(t);
  net.body = '<a href="/article">Valley</a><script>if(localStorage.length||sessionStorage.length||document.cookie)' +
    'document.querySelector("a").remove();localStorage.seen="yes";sessionStorage.seen="yes";document.cookie="seen=yes"</script>';
  const other = '<link rel="stylesheet" href="/base.css">';
  net.article = '<h1>Valley</h1>' + map + other + plainLink;
  const ordinary = { headers: { 'content-type': 'text/css' }, body: 'a{color:navy}' };
  net.scripts = { '/base.css': ordinary, [plainStyle]: inlineFile('INLINE') };
  const request = 'Follow Valley, then check the Campsites checkbox';
  const review = await preview(request);
  assert.deepEqual(net.lookups, []);
  const result = await allow(review);
  assert.equal(result.status, 'complete', result.reason);
  assert.equal(result.inlineStyles, 1);
  assert.deepEqual(result.confirmed.map(s => s.check), ['destination', 'checked']);
  assert.equal(result.commands, 3);
  assert.equal(result.requests, 4);
  await assert.rejects(allow(review));
  const saved = await app('approve', { token: result.approve });
  const fresh = workspace(root);
  t.after(fresh.close);
  const reopened = await fresh('open', saved);
  assert.equal(reopened.inlineStyles, 1);
  assert.equal(fresh.handoff(saved.key).inlineStyles, 1);
  const { plan } = JSON.parse(readFileSync(join(root, readdirSync(root).find(f => f.startsWith('d-')))));
  for (const change of [{ inlineStyles: 0 }, { inlineStyles: 2 }, { styleResponses: undefined },
    { styleResponses: [null, null] }, { styleResponses: [null, { filename: 'inline' }] }]) {
    assert.throws(() => render({ ...plan, ...change }));
  }
  assert.equal((await allow(await preview(request))).status, 'complete');
  async function replay(files, article = net.article, home = net.body) {
    const { cwd, contents } = await extract(t, fresh, await fresh('export', saved));
    assert.doesNotMatch(contents.toString(), /assets\/layout\.css|\/base\.css/);
    simulateDocuments(cwd, home, article, false, {}, files);
    return replayExtraction(cwd);
  }
  const log = await replay(net.scripts);
  assert.equal(log.unassisted.outcome, 'completed');
  assert.equal(log.requests, 4);
  assert.equal(log.modelCalls, 0);
  assert.equal(log.inlineStyles, 1);
  for (const file of [inlineFile('attachment'), inlineFile('inline; filename=changed'), inlineFile(namedStyle),
    { ...inlineFile(), fields: { 'content-type': ['text/css'], 'content-disposition': ['inline', 'inline'] } },
    { ...ordinary, body: showMap }, inlineFile('inline', showMap + '/*changed*/'),
    inlineFile('inline', showMap, 'text/css; charset=utf-8')]) {
    await assert.rejects(replay({ ...net.scripts, [plainStyle]: file }), { code: 1, stdout: /^indeterminate / });
  }
  for (const article of [net.article.replace(plainLink, '<style>' + showMap + '</style>'),
    net.article.replace(plainStyle, '/changed.css'), net.article.replace('Campsites', 'Something else'),
    net.article.replace(other, '')]) {
    await assert.rejects(replay({ ...net.scripts, '/changed.css': inlineFile() }, article), { code: 1, stdout: /^indeterminate / });
  }
  await assert.rejects(replay(net.scripts, net.article, net.body + plainLink), { code: 1, stdout: /^indeterminate / });
});

for (const [kind, disposition] of [['bare', 'inline'], ['named', namedStyle]]) {
  test('inline stylesheet reaches Chromium without disposition or cookies, ' + kind, async t => {
    const net = transport(t.mock);
    net.body = map + plainLink;
    net.scripts = { [plainStyle]: inlineFile(disposition) };
    net.scripts[plainStyle].headers['set-cookie'] = 'sample=value';
    const browser = await chromium.launch();
    t.after(() => browser.close());
    const page = await browser.newPage({ offline: true, serviceWorkers: 'block', acceptDownloads: false });
    const guard = await protectInteractive(page, start, { blockedRequests: 0 });
    const response = page.waitForResponse(r => r.request().resourceType() === 'stylesheet');
    await page.goto(await guard.begin());
    guard.confirm();
    const headers = await (await response).allHeaders();
    assert.equal(headers['content-type'], 'text/css');
    assert.equal(headers['x-content-type-options'], 'nosniff');
    assert.equal(headers['content-disposition'], undefined);
    assert.equal(headers['set-cookie'], undefined);
    assert.deepEqual(await page.context().cookies(), []);
    assert.equal(await page.getByRole('checkbox', { name: 'Campsites' }).isVisible(), true);
  });
}

for (const operator of [false, true]) {
  test('inline stylesheet retains ' + (operator ? 'operator' : 'version') + ' checks in the app and ZIP', async t => {
    const { app, net, explore } = setup(t, operator ? [reviewed()] : undefined);
    const path = operator ? theme : cssPath;
    net.body = map + (operator ? linkedTheme : stylesheet);
    net.scripts = { [path]: inlineFile() };
    const result = await explore(checkMap);
    assert.equal(result.status, 'complete', result.reason);
    assert.equal(result.inlineStyles, 1);
    const saved = await app('approve', { token: result.approve });
    const { cwd } = await extract(t, app, await app('export', saved));
    simulateDocuments(cwd, net.body, '', false, {}, net.scripts);
    assert.equal((await replayExtraction(cwd)).unassisted.outcome, 'completed');
    if (operator) {
      net.scripts[path].body += '/*changed*/';
      assert.equal((await explore(checkMap)).boundary, 'styleChanged');
    }
  });
}

test('stylesheet filename must match the requested CSS file and be the only parameter', async t => {
  const { net, explore } = setup(t);
  net.body = map + plainLink;
  const valid = inlineFile(namedStyle);
  const wrong = 'inline; filename=private-marker.css';
  const rejected = ['inline;', 'inline; filename', 'inline; filename=', 'inline; filename=""',
    'inline; name=layout.css', 'inline; filename="layout.css', 'inline; filename=layout.css"',
    'inline; filename=layout.css;', 'inline; filename=layout.css; filename=layout.css',
    'inline; filename=layout.css; FILENAME=other.css', 'inline; filename=layout.css; size=5',
    "inline; filename*=UTF-8''layout.css", 'inline; filename*0=layout.css',
    namedStyle + "; filename*=UTF-8''layout.css", namedStyle + ', attachment', 'attachment; filename=layout.css',
    'inline; filename="/layout.css"', 'inline; filename="../layout.css"', 'inline; filename="a\\layout.css"',
    'inline; filename=lay%6fut.css', 'inline; filename="layout.css.exe"', 'inline; filename="layöut.css"',
    'inline; filename=LAYOUT.css', wrong];
  const cases = rejected.map(v => inlineFile(v));
  for (const fields of [undefined, {}, { ...valid.fields, 'content-disposition': [namedStyle, namedStyle] },
    { ...valid.fields, 'content-disposition': [namedStyle, 'attachment'] },
    { ...valid.fields, 'content-type': ['text/css', 'text/css'] }]) cases.push({ ...valid, fields });
  cases.push(inlineFile(namedStyle, showMap, 'text/html'), { ...valid, status: 403 },
    ...[{ location: start }, { refresh: '0' }, { 'content-encoding': 'gzip' }]
      .map(headers => ({ ...valid, headers: { ...valid.headers, ...headers } })));
  for (const file of cases) {
    net.scripts = { [plainStyle]: file };
    const result = await explore(checkMap);
    assert.equal(result.reason, 'boundary');
    assert.equal(result.resource, 'stylesheet');
    if (file.headers['content-disposition'] === wrong) assert.equal(result.responseRule, 'inlineNameMismatch');
    assert.equal(result.approve, undefined);
    assert.deepEqual(result.confirmed, []);
    assert.deepEqual(net.requests.splice(0), ['/', plainStyle]);
    assert.doesNotMatch(JSON.stringify(result), /private-marker|layout\.css|filename=/);
  }
  net.scripts = { [plainStyle]: valid };
  net.body = map + '<script>document.head.insertAdjacentHTML("beforeend", ' + JSON.stringify(plainLink) + ')</script>';
  assert.equal((await explore(checkMap)).boundary, 'styleSource');
});

test('stylesheet filename verifies fresh controls and pins the response without retaining the name', async t => {
  const { net, preview, allow, app, root } = setup(t);
  const marker = /layout\.css|trail-map\.css|inline\s*;\s*filename\s*=/i;
  net.body = '<a href="/article">Valley</a><script>if(localStorage.length||sessionStorage.length||document.cookie)' +
    'document.querySelector("a").remove();localStorage.seen="yes";sessionStorage.seen="yes";document.cookie="seen=yes"</script>';
  net.article = '<h1>Valley</h1>' + map + stylesheet + plainLink;
  net.scripts = { [cssPath]: inlineFile('Inline\t; FILENAME = trail-map.css', 'a{color:navy}'), [plainStyle]: inlineFile(namedStyle) };
  const request = 'Follow Valley, then check the Campsites checkbox';
  const visit = await preview(request);
  assert.deepEqual(net.lookups, []);
  const result = await allow(visit);
  assert.equal(result.status, 'complete', result.responseRule);
  assert.deepEqual(result.confirmed.map(s => s.check), ['destination', 'checked']);
  assert.equal(result.inlineStyles, 2);
  assert.equal(result.commands, 3);
  assert.equal(result.requests, 4);
  await assert.rejects(allow(visit));
  const saved = await app('approve', { token: result.approve });
  assert.equal((await allow(await preview(request))).status, 'complete');
  const fresh = workspace(root);
  t.after(fresh.close);
  const reopened = await fresh('open', saved);
  assert.equal(reopened.inlineStyles, 2);
  assert.doesNotMatch(JSON.stringify([result, reopened, fresh.handoff(saved.key)]), marker);
  const record = readFileSync(join(root, readdirSync(root).find(f => f.startsWith('d-'))), 'utf8');
  assert.doesNotMatch(record, marker);
  const { plan } = JSON.parse(record);
  const invalid = structuredClone(plan);
  const files = invalid.styleResponses[1];
  files[Object.keys(files)[0]] = 'inline:named:layout.css';
  assert.throws(() => render(invalid));
  async function replay(file, page = net.article) {
    const { cwd, contents } = await extract(t, fresh, await fresh('export', saved));
    assert.doesNotMatch(contents.toString(), marker);
    assert.doesNotMatch(readFileSync(join(cwd, 'journey.spec.mjs'), 'utf8'), marker);
    simulateDocuments(cwd, net.body, page, false, {}, { ...net.scripts, [plainStyle]: file });
    return replayExtraction(cwd);
  }
  const log = await replay(net.scripts[plainStyle]);
  assert.equal(log.unassisted.outcome, 'completed');
  assert.equal(log.modelCalls, 0);
  assert.equal(log.inlineStyles, 2);
  assert.doesNotMatch(JSON.stringify(log), marker);
  for (const file of [inlineFile(), inlineFile('inline; filename=layout.css'), inlineFile('inline; filename="other.css"'),
    inlineFile(namedStyle + '; filename=layout.css'), inlineFile('attachment; filename=layout.css'),
    inlineFile(namedStyle, showMap + '/* changed */'), inlineFile(namedStyle, showMap, 'text/css; charset=utf-8')]) {
    await assert.rejects(replay(file), { code: 1, stdout: /^indeterminate / });
  }
  for (const page of [net.article.replace(plainLink, '<style>' + showMap + '</style>'),
    net.article.replace('Campsites', 'Something else')]) {
    await assert.rejects(replay(net.scripts[plainStyle], page), { code: 1, stdout: /^indeterminate / });
  }
});

test('inline script on the first page cannot enable scripts on a later native dialog page', async t => {
  const { net, app, explore } = setup(t);
  const source = '<script defer src="/setup.js"></script>';
  net.body = exhibits + source;
  net.article = '<h1>Exhibits</h1>' + sidebar(calendar);
  const file = { headers: { 'content-type': 'text/javascript', 'content-disposition': 'inline' },
    fields: { 'content-type': ['text/javascript'], 'content-disposition': ['inline'] },
    body: 'if (location.pathname !== "/") document.body.remove();' };
  const page = '<h1>Calendar Dialog</h1>' + density(radio) + nativeModal;
  const request = [headerLink, sideLink, choose, closeBrief].join('\n');
  net.scripts = { '/setup.js': file, '/calendar': { body: page + source } };
  const denied = await explore(request);
  assert.equal(denied.boundary, 'scriptError');
  assert.equal(denied.scriptInitiator, undefined);
  assert.equal(denied.approve, undefined);
  assert.deepEqual(net.requests.splice(0), ['/', '/setup.js', '/article', '/calendar']);
  net.scripts['/calendar'].body = page;
  const result = await explore(request);
  assert.equal(result.status, 'complete', result.boundary);
  assert.equal(result.inlineScripts, 1);
  assert.deepEqual(net.requests, ['/', '/setup.js', '/article', '/calendar']);
  assert.deepEqual(result.confirmed.map(s => s.check), ['destination', 'destination', 'selected', 'dialog', 'dismiss']);
  const saved = await app('approve', { token: result.approve });
  const { cwd } = await extract(t, app, await app('export', saved));
  simulateDocuments(cwd, net.body, net.article, false, {}, net.scripts);
  const log = await replayExtraction(cwd);
  assert.equal(log.unassisted.outcome, 'completed');
  assert.equal(log.inlineScripts, 1);
  assert.equal(log.requests, 4);
  const changed = await extract(t, app, await app('export', saved));
  net.scripts['/calendar'].body = page + source;
  simulateDocuments(changed.cwd, net.body, net.article, false, {}, net.scripts);
  await assert.rejects(replayExtraction(changed.cwd), { code: 1, stdout: /^indeterminate / });
});

test('guest operation diagnostics distinguish observed events, page signals and browser policy evidence', async t => {
  const { net, explore, root } = setup(t);
  for (const [rule, trigger, policy] of [
    ['frameattached', "document.body.append(document.createElement('iframe'))"],
    ['socket', "new WebSocket('wss://other.example.org/private-marker')"],
    ['navigation', "location.hash='private-marker'"],
    ['pageSignal', "window.open('/private-marker')"],
    ['pageSignal', 'document.forms[0].requestSubmit()'],
    ['pageSignal', "console.warn('a11yQuest:scope-stop')"],
    ['serviceWorkerSignal', "console.warn('Service Worker registration blocked by Playwright')"],
    ['pageSignal', "dispatchEvent(new SecurityPolicyViolationEvent('securitypolicyviolation',{effectiveDirective:'worker-src'}))"],
    ['pageSignal', "try{eval('1')}catch{}", 'eval'],
    ['pageSignal', "try{new Function('return 1')()}catch{}", 'eval'],
    ['pageSignal', "try{new Worker('/private-marker.js')}catch{}", 'worker'],
    ['pageSignal', "fetch('data:text/plain,private-marker').catch(()=>{})", 'connection'],
    ['pageSignal', "document.head.append(Object.assign(document.createElement('base'),{href:'/private-marker'}))", 'base'],
  ]) {
    net.body = '<form></form><script>' + trigger + '</script>' + body;
    const result = await explore();
    assert.equal(result.boundary, 'operation', trigger);
    assert.equal(result.operationRule, rule, trigger);
    assert.equal(result.operationPolicy, policy, trigger);
    assert.equal(result.blockedRequests, 1);
    assert.deepEqual(net.requests.splice(0), ['/']);
    assert.equal(result.approve, undefined);
    assert.deepEqual(result.confirmed, []);
    assert.doesNotMatch(JSON.stringify(result), /private-marker|scope-stop|Service Worker registration/);
  }
  for (const name of readdirSync(root, { recursive: true }).filter(p => p.endsWith('.json'))) {
    assert.doesNotMatch(readFileSync(join(root, name), 'utf8'), /private-marker|scope-stop|Service Worker registration/);
  }
});

test('guest operation diagnostics keep an incomplete response and navigation state separate', async t => {
  const net = transport(t.mock);
  const browser = await chromium.launch();
  t.after(() => browser.close());
  for (const rule of ['incomplete', 'start', 'landing', 'arrival', 'transition', 'dialogSetup']) {
    const page = await browser.newPage({ offline: true, serviceWorkers: 'block', acceptDownloads: false });
    const counts = { blockedRequests: 0 };
    const guard = await protectInteractive(page, start, counts, undefined, rule === 'landing' ? start + 'other' : undefined);
    net.complete = rule !== 'incomplete';
    if (rule === 'incomplete' || rule === 'landing') await assert.rejects(guard.begin());
    if (rule === 'start') { await guard.begin(); await assert.rejects(guard.begin()); }
    if (rule === 'arrival') assert.throws(() => guard.confirm());
    if (rule === 'transition') assert.throws(() => guard.arm(start));
    if (rule === 'dialogSetup') assert.throws(() => guard.forDialog(-1));
    assert.equal(counts.boundary, 'operation');
    assert.equal(counts.operationRule, rule);
    assert.equal(counts.blockedRequests, 1);
    assert.equal(counts.operationPolicy, undefined);
    await page.close();
  }
  assert.deepEqual(net.requests, ['/', '/', '/']);
});

test('guest operation diagnostics preserve the first stop even without audits', async t => {
  const net = transport(t.mock);
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ offline: true, serviceWorkers: 'block', acceptDownloads: false });
  t.mock.method(page.context(), 'newCDPSession', async () => { throw new Error('unavailable'); });
  net.body = '<script>try{eval("1")}catch{}</script>' + body;
  const counts = { blockedRequests: 0 };
  const guard = await protectInteractive(page, start, counts);
  const closed = page.waitForEvent('close', { timeout: 5000 });
  await page.goto(await guard.begin()).catch(() => {});
  await closed;
  page.emit('worker');
  assert.throws(() => guard.confirm());
  assert.equal(counts.operationRule, 'pageSignal');
  assert.equal(counts.operationPolicy, undefined);
  assert.equal(counts.blockedRequests, 1);
  assert.deepEqual(net.requests, ['/']);
});

test('guest operation diagnostics stay local across a fresh grant and independent ZIP replay', async t => {
  const { net, app, root, preview, allow, explore } = setup(t);
  const label = 'Follow Read article';
  const page = '<a href="/article">Read article</a>' +
    '<script>if(localStorage.length||sessionStorage.length||document.cookie)document.querySelector("a").remove();' +
    'localStorage.seen="yes";sessionStorage.seen="yes";document.cookie="seen=yes"</script>';
  const changed = [
    '<script>try{eval("1")}catch{}</script>',
    '<iframe></iframe>',
    '<script>window.open("/private-marker")</script>',
    '<script>new WebSocket("wss://other.example.org/private-marker")</script>',
  ];
  net.body = page + changed[0];
  net.article = '<h1>Read article</h1>';
  const visit = await preview(label);
  const denied = await allow(visit);
  assert.equal(denied.operationPolicy, 'eval');
  assert.equal(denied.approve, undefined);
  await assert.rejects(allow(visit));
  assert.deepEqual(net.requests.splice(0), ['/']);
  assert.deepEqual((await app('home')).saved, []);
  net.body = page;
  const result = await explore(label);
  assert.equal(result.status, 'complete');
  assert.deepEqual(net.requests, ['/', '/article']);
  const saved = await app('approve', { token: result.approve });
  const fresh = workspace(root);
  t.after(fresh.close);
  const absent = /operationRule|operationPolicy|observePolicy|operation-diagnostic|stopOperation|checkOperation|Audits\.enable|private-marker/;
  assert.doesNotMatch(JSON.stringify([result, fresh.handoff(saved.key)]), absent);
  async function replay(extra = '') {
    const { cwd, contents } = await extract(t, fresh, await fresh('export', saved));
    assert.doesNotMatch(contents.toString(), absent);
    assert.doesNotMatch(readFileSync(join(cwd, 'journey.spec.mjs'), 'utf8'), absent);
    simulateDocuments(cwd, page + extra, net.article);
    return replayExtraction(cwd);
  }
  const log = await replay();
  assert.equal(log.unassisted.outcome, 'completed');
  assert.equal(log.modelCalls, 0);
  assert.doesNotMatch(JSON.stringify(log), absent);
  for (const extra of changed) await assert.rejects(replay(extra), { code: 1, stdout: /^indeterminate / });
});

const caughtEvaluation = 'try{new Function("document.title=1")()}catch(error){if(error.name!=="EvalError")throw error}';
const setupScript = code => '<script>' + code + '</script>';
const afterDenial = exhibits + setupScript(caughtEvaluation);

test('blocked evaluation recovery requires the named header, link and actual arrival', async t => {
  const { net, preview, allow, explore } = setup(t);
  net.article = '<h1>Exhibits</h1>';
  net.body = afterDenial;
  const visit = await preview(headerLink);
  assert.equal(visit.evaluationPolicy, 3);
  assert.deepEqual(net.requests, []);
  const result = await allow(visit);
  assert.equal(result.status, 'complete', JSON.stringify(result));
  assert.equal(result.blockedEvaluation, 1);
  assert.equal(result.blockedRequests, 0);
  assert.deepEqual(result.confirmed[0].scopePath.map(s => s.role), ['banner', 'navigation']);
  assert.equal(result.confirmed[0].check, 'destination');
  assert.deepEqual(net.requests.splice(0), ['/', '/article']);
  await assert.rejects(allow(visit));
  const outside = afterDenial.replaceAll('header', 'main');
  for (const markup of [outside, afterDenial + exhibits, afterDenial.replace('Exhibits', 'Other'),
    afterDenial.replace('/article', '/checkout'), afterDenial.replace('/article', 'https://other.example.org/'),
    afterDenial.replace('<a ', '<a onclick="return false" ')]) {
    net.body = markup;
    const denied = await explore(headerLink);
    assert.equal(denied.status, 'interrupted');
    assert.equal(denied.approve, undefined);
    assert.deepEqual(net.requests.splice(0), ['/']);
  }
  net.body = afterDenial;
  net.article = '<h1>Another page</h1>';
  assert.equal((await explore(headerLink)).status, 'interrupted');
  assert.deepEqual(net.requests, ['/', '/article']);
});

for (const count of [1, 2]) test('blocked evaluation recovery keeps one grant, empty storage and all five checks through a fresh ZIP with ' + count + ' refusal(s)', async t => {
  const { app, net, root, preview, allow } = setup(t);
  const request = [headerLink, sideLink, choose, closeBrief].join('\n');
  net.body = exhibits + '<script defer src="/setup.js"></script>';
  net.article = '<h1>Exhibits</h1>' + sidebar(calendar);
  const page = '<h1>Calendar Dialog</h1>' + density(radio) + nativeModal;
  const state = 'if(localStorage.length||sessionStorage.length||document.cookie)document.querySelector("a").remove();' +
    'localStorage.seen="yes";sessionStorage.seen="yes";document.cookie="seen=yes";';
  const file = { headers: { 'content-type': 'text/javascript', 'content-disposition': 'inline' },
    fields: { 'content-type': ['text/javascript'], 'content-disposition': ['inline'] },
    body: state + caughtEvaluation.repeat(count) + ';/* private-marker */' };
  net.scripts = { '/calendar': { body: page }, '/setup.js': file };
  const visit = await preview(request);
  assert.deepEqual(net.requests, []);
  const result = await allow(visit);
  assert.equal(result.status, 'complete', JSON.stringify(result));
  assert.equal(result.blockedEvaluation, count);
  t.diagnostic(count + ' refusal(s), five guest actions in ' + result.browserMs + ' ms');
  assert.equal(result.inlineScripts, 1);
  assert.deepEqual(result.confirmed.map(s => s.check), ['destination', 'destination', 'selected', 'dialog', 'dismiss']);
  assert.deepEqual(net.requests.splice(0), ['/', '/setup.js', '/article', '/calendar']);
  await assert.rejects(allow(visit));
  const saved = await app('approve', { token: result.approve });
  assert.equal(saved.blockedEvaluation, count);
  const fresh = workspace(root);
  t.after(fresh.close);
  assert.equal((await fresh('open', saved)).blockedEvaluation, count);
  assert.equal(fresh.handoff(saved.key).blockedEvaluation, count);
  assert.doesNotMatch(JSON.stringify([result, saved, fresh.handoff(saved.key)]), /private-marker|evaluationDigest|setup\.js/);
  async function replay({ first = net.body, second = net.article, third = page, script = file } = {}) {
    const { cwd } = await extract(t, fresh, await fresh('export', saved));
    assert.doesNotMatch(readFileSync(join(cwd, 'journey.spec.mjs'), 'utf8'), /private-marker|setup\.js/);
    simulateDocuments(cwd, first, second, false, {}, { '/calendar': { body: third }, '/setup.js': script });
    return replayExtraction(cwd);
  }
  const log = await replay();
  assert.equal(log.unassisted.outcome, 'completed');
  assert.equal(log.blockedEvaluation, count);
  assert.equal(log.modelCalls, 0);
  for (const change of [
    { first: net.body.replaceAll('header', 'main') },
    { first: net.body.replace('/article', '/wrong') },
    { first: net.body + setupScript(caughtEvaluation) },
    { first: net.body + setupScript('window.open()') },
    { script: { ...file, body: file.body + ' ' } },
    { second: net.article.replace('Exhibits', 'Something else') },
    { second: net.article.replace('Widgets', 'Something else') },
    { second: net.article + setupScript(caughtEvaluation) },
    { third: page.replace('Compact', 'Other') },
    { third: page.replace('command="show-modal"', 'command="hide-popover"') },
    { third: page.replace('Proceed', 'Other') },
    { third: page + '<script src="/setup.js"></script>' },
  ]) {
    assert.notDeepEqual({ first: net.body, second: net.article, third: page, script: file, ...change },
      { first: net.body, second: net.article, third: page, script: file });
    await assert.rejects(replay(change), { code: 1, stdout: /^indeterminate / }, JSON.stringify(change));
  }
});

test('blocked evaluation recovery cannot excuse other stops, fabricated signals or repeated attempts', async t => {
  const { app, net, explore } = setup(t);
  net.article = '<h1>Exhibits</h1>';
  const fake = "dispatchEvent(new SecurityPolicyViolationEvent('securitypolicyviolation'," +
    "{effectiveDirective:'script-src',blockedURI:'eval',disposition:'enforce'}))";
  for (const code of [
    fake, "console.warn('a11yQuest:blocked-evaluation')", 'eval("1")',
    'for(let i=0;i<2;i++){' + caughtEvaluation + '}',
    ...['throw Error("after two")', 'window.open()', 'document.forms[0].requestSubmit()',
      "console.warn('a11yQuest:blocked-evaluation forged 2')"].map(operation => caughtEvaluation.repeat(2) + ';' + operation),
    ...[fake, 'throw Error("private-marker")', "console.warn('a11yQuest:scope-stop')",
      "console.warn('a11yQuest:blocked-evaluation')", 'window.open()', 'console.warn=()=>{};window.open()',
      'document.forms[0].requestSubmit()', 'document.forms[0].submit("extra")',
      "new WebSocket('wss://other.example.org/private-marker')", 'new Worker("/private-marker.js")',
      'document.body.append(document.createElement("iframe"))', "fetch('/private-marker',{method:'POST'})",
      "try{eval('1')}catch{};try{eval('2')}catch{}", "document.head.append(Object.assign(document.createElement('base'),{href:'/'}))",
    ].map(operation => caughtEvaluation + ';' + operation),
  ]) {
    net.body = '<form></form>' + exhibits + setupScript(code);
    const result = await explore(headerLink);
    assert.equal(result.reason, 'boundary', code);
    assert.deepEqual(result.confirmed, []);
    assert.equal(result.approve, undefined);
    assert.deepEqual(net.requests.splice(0), ['/'], code);
  }
  net.body = exhibits + setupScript(caughtEvaluation.repeat(2));
  const valid = net.body;
  for (const broken of [exhibits + valid, valid.replaceAll('header', 'main'),
    valid.replace('/article', '/checkout'), valid.replace('<a ', '<a onclick="return false" ')]) {
    net.body = broken;
    const result = await explore(headerLink);
    assert.equal(result.blockedEvaluation, 2);
    assert.equal(result.status, 'interrupted');
    assert.equal(result.approve, undefined);
    assert.deepEqual(net.requests.splice(0), ['/']);
  }
  net.body = valid;
  assert.equal((await explore('Follow Exhibits')).reason, 'boundary');
  assert.deepEqual(net.requests.splice(0), ['/']);
  net.article += setupScript(caughtEvaluation);
  assert.equal((await explore(headerLink)).reason, 'boundary');
  assert.deepEqual(net.requests.splice(0), ['/', '/article']);
  assert.deepEqual((await app('home')).saved, []);
});

// Let the original Chromium command finish before injecting test timing.
function atEvaluationCutoff(t, context, action, observe) {
  const attach = context.newCDPSession.bind(context);
  t.mock.method(context, 'newCDPSession', async target => {
    const session = await attach(target);
    observe?.(session);
    const send = session.send.bind(session);
    t.mock.method(session, 'send', async (method, ...args) => {
      const reply = await send(method, ...args);
      if (method === 'Page.removeScriptToEvaluateOnNewDocument') setImmediate(action);
      return reply;
    });
    return session;
  });
}

// Hold Chromium's real events at the test boundary. Release them on the
// next turn after the cutoff, or omit them. Never manufacture evidence.
test('blocked evaluation synchronization distinguishes delayed and missing reports in isolated guests', async t => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const net = transport(t.mock);
  for (const count of [1, 2]) for (const gap of ['event', 'signal', 'both']) for (const release of [true, false]) {
    net.body = exhibits + setupScript(caughtEvaluation.repeat(count));
    const page = await browser.newPage({ offline: true, serviceWorkers: 'block', acceptDownloads: false });
    const context = page.context();
    const held = [];
    function hold(target, name, matches) {
      const emit = target.emit.bind(target);
      t.mock.method(target, 'emit', (event, ...args) => {
        if (event !== name || !matches(args[0])) return emit(event, ...args);
        held.push(() => emit(event, ...args));
        return true;
      });
    }
    if (gap !== 'event') hold(page, 'console', m => m.text().startsWith('a11yQuest:blocked-evaluation'));
    atEvaluationCutoff(t, context, () => {
      if (release) held.forEach(emit => emit());
    }, session => {
      if (gap !== 'signal') hold(session, 'Runtime.bindingCalled', e => e.name === 'reportRefusal');
    });
    const counts = { blockedRequests: 0 };
    const guard = await protectInteractive(page, start, counts);
    await guard.forHeader();
    await page.goto(await guard.begin());
    assert.equal(await page.title(), '');
    if (release) {
      await guard.sealEvaluation();
      guard.confirm();
      assert.equal(counts.evaluationDelay, gap);
      assert.equal(counts.evaluationMissing, undefined);
      assert.equal(counts.blockedEvaluation, count);
      assert.equal(counts.blockedRequests, 0);
    } else {
      await assert.rejects(guard.sealEvaluation());
      assert.throws(() => guard.confirm());
      assert.equal(counts.evaluationRule, 'incomplete');
      assert.equal(counts.evaluationMissing, gap);
      assert.equal(counts.evaluationDelay, undefined);
      assert.equal(counts.blockedEvaluation, undefined);
      assert.equal(counts.blockedRequests, 1);
    }
    assert.equal(held.length, gap === 'both' ? 2 * count : count);
    assert.deepEqual(net.requests.splice(0), ['/']);
    await context.close();
  }
});

test('blocked evaluation synchronization stops a new request or a pending delivery before the first action', async t => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const net = transport(t.mock);
  net.body = exhibits + setupScript('addEventListener("securitypolicyviolation",e=>e.stopImmediatePropagation(),true);' +
    caughtEvaluation);
  for (const pending of [false, true]) {
    const page = await browser.newPage({ offline: true, serviceWorkers: 'block', acceptDownloads: false });
    const context = page.context();
    const request = () => page.evaluate(() => {
      const script = document.createElement('script');
      script.src = '/other.js';
      document.head.appendChild(script);
    });
    const held = Promise.withResolvers();
    let deliver;
    atEvaluationCutoff(t, context, () => pending ? deliver() : request().catch(() => {}));
    const counts = { blockedRequests: 0 };
    const guard = await protectInteractive(page, start, counts);
    await guard.forHeader();
    await page.goto(await guard.begin());
    if (pending) {
      net.hold = (_, respond) => held.resolve(() => respond(Object.assign(Readable.from([Buffer.from('void 0')]), {
        statusCode: 200, complete: true, headers: { 'content-type': 'text/javascript' },
      })));
      await request();
      deliver = await held.promise;
    }
    await assert.rejects(guard.sealEvaluation());
    assert.throws(() => guard.confirm());
    assert.equal(counts.boundary, pending ? 'evaluationDelivery' : 'evaluationRequest');
    assert.equal(counts.evaluationMissing, undefined);
    assert.equal(counts.blockedRequests, 1);
    assert.deepEqual(net.requests.splice(0), pending ? ['/', '/other.js'] : ['/']);
    await context.close();
  }
});

test('blocked evaluation recovery matches every ordered audit, event and guest signal before sealing', async () => {
  async function trial(sequence, expected, bytes = 'sample') {
    const session = new EventEmitter();
    session.send = async method => method === 'Page.addScriptToEvaluateOnNewDocument' ? { identifier: 'one' } : {};
    const reject = rule => { throw new Error('refused ' + rule); };
    let verified = true;
    const proof = await blockedEvaluation(null, session, reject, expected, { verifiedPosition: () => verified });
    proof.policy('synthetic policy');
    proof.source(start, Buffer.from(bytes));
    const controller = new AbortController();
    let result, settling;
    async function deliver(item) {
      if (item === 'wait') {
        settling = proof.seal(controller.signal);
        await Promise.resolve();
        assert.equal(proof.waiting, true);
      }
      if (item === 'cancel') controller.abort();
      const column = Number(item.at(-1));
      if (item.startsWith('audit') || item === 'report') session.emit('Audits.issueAdded', { issue: { details: {
        contentSecurityPolicyIssueDetails: { violatedDirective: 'script-src', isReportOnly: item === 'report',
          contentSecurityPolicyViolationType: 'kEvalViolation', sourceCodeLocation: { url: start, lineNumber: 1, columnNumber: column } },
      } } });
      if (item.startsWith('signal')) proof.reported('a11yQuest:blocked-evaluation visit ' + column, 'visit');
      if (item === 'otherGuest') proof.reported('a11yQuest:blocked-evaluation other 2', 'visit');
      if (item === 'seal') result = await proof.seal();
      if (item === 'stale') verified = false;
      if (item.startsWith('event')) session.emit('Runtime.bindingCalled', {
        name: 'reportRefusal', payload: JSON.stringify([start, 2, column + 1]),
      });
    }
    try {
      for (const item of sequence.split(' ')) await deliver(item);
      return settling ? await settling : result;
    } finally {
      controller.abort();
      await settling?.catch(() => {});
      assert.equal(proof.waiting, false);
    }
  }
  const first = 'audit1 event1 signal1';
  const both = first + ' audit2 event2 signal2';
  const single = await trial(first + ' seal');
  const pair = await trial(both + ' seal');
  assert.equal(pair.length, 2);
  assert.notEqual(pair[0], pair[1]);
  assert.deepEqual(single, [pair[0]]);
  assert.deepEqual(await trial('audit1 signal1 event1 seal', single), single);
  assert.deepEqual(await trial('audit1 signal1 wait event1', single), single);
  assert.deepEqual(await trial('audit1 audit2 event1 wait signal1 signal2 event2', pair), pair);
  await assert.rejects(trial('audit1 wait cancel'), { name: 'AbortError' });
  await assert.rejects(trial('audit1 wait audit2 event1 signal1'), /late/);
  await assert.rejects(trial('audit1 wait stale signal1 event1'), /source/);
  await assert.rejects(trial('audit1 wait signal1'), /incomplete/);
  for (const sequence of [
    'audit1 wait otherGuest', 'audit1 wait signal2', 'audit1 wait event2',
    'audit1 event1 wait event1', 'audit1 signal1 wait signal1',
    'audit1 audit2 wait signal2 signal1', 'audit1 audit2 wait event2 event1',
    'audit1 wait event1 signal1 event1', 'audit1 wait event1 signal1 signal1',
  ]) await assert.rejects(trial(sequence), /refused/, sequence);
  assert.deepEqual(await trial('audit1 audit2 signal1 event1 event2 signal2 seal', pair), pair);
  assert.equal(await trial('seal'), undefined);
  for (const sequence of [
    'audit1 seal', 'event1', 'signal1', 'audit1 event1 seal', 'audit1 signal1 seal', 'report event1 signal1 seal',
    'audit1 event2 signal1 seal', 'audit1 audit1', 'audit1 event1 event1', 'audit1 signal1 signal1',
    'audit1 audit2 event2 event1 signal1 signal2 seal', 'audit1 audit2 event1 event2 signal2 signal1 seal',
    first + ' audit2 signal2 seal', first + ' audit2 event2 seal', first + ' audit2 event2 otherGuest seal',
    first + ' audit2 event1 signal2 seal', both + ' stale seal', both + ' audit3', both + ' signal3', both + ' event3',
    ...[first, both].flatMap(seq => ['event1', 'audit1', 'signal1'].map(item => seq + ' seal ' + item)),
  ]) await assert.rejects(trial(sequence), /refused/, sequence);
  await assert.rejects(trial('seal', single), /incomplete/);
  await assert.rejects(trial(first + ' seal', pair), /incomplete/);
  await assert.rejects(trial(both + ' seal', single), /changed/);
  await assert.rejects(trial(both + ' seal', pair.toReversed()), /changed/);
  await assert.rejects(trial(both + ' seal', pair, 'changed'), /changed/);
});

test('blocked evaluation recovery binds the original document and cannot be added to a clean ZIP', async t => {
  const { net, app, explore } = setup(t);
  net.article = '<h1>Exhibits</h1>';
  for (const first of [exhibits, afterDenial]) {
    net.body = first;
    const result = await explore(headerLink);
    assert.equal(result.status, 'complete');
    const saved = await app('approve', { token: result.approve });
    async function replay(body, extraPolicy) {
      const { cwd } = await extract(t, app, await app('export', saved));
      const script = readFileSync(join(cwd, 'journey.spec.mjs'), 'utf8');
      assert.equal(script.includes('reportRefusal'), first === afterDenial);
      assert.equal(script.includes('async function synchronize('), first === afterDenial);
      assert.doesNotMatch(script, /compareReports|evaluationReports|evaluationDelay|evaluationMissing|get delayed/);
      const files = extraPolicy ? { '/': { headers: { 'content-security-policy': extraPolicy } } } : {};
      simulateDocuments(cwd, body, net.article, false, {}, files);
      return replayExtraction(cwd);
    }
    const log = await replay(first);
    assert.equal(log.unassisted.outcome, 'completed');
    assert.equal(log.blockedEvaluation, first === afterDenial ? 1 : undefined);
    await assert.rejects(replay(first === afterDenial ? exhibits : afterDenial), { code: 1, stdout: /^indeterminate / });
    if (first === afterDenial) {
      await assert.rejects(replay(first + ' '), { code: 1, stdout: /^indeterminate / });
      // The original bytes match. The second enforced report must still stop replay.
      await assert.rejects(replay(first, "script-src 'unsafe-inline' https:"), { code: 1, stdout: /^indeterminate / });
    }
  }
});

test('script initiator observation keeps the stop for repeated reports from one evaluation under two policies', async t => {
  const { net, explore } = setup(t);
  net.body = afterDenial;
  net.headers['content-security-policy'] = "script-src 'unsafe-inline' https:";
  const result = await explore(headerLink);
  assert.equal(result.boundary, 'evaluation');
  assert.equal(result.evaluationRule, 'repeated');
  assert.equal(result.scriptInitiator, undefined);
  assert.equal(result.approve, undefined);
  assert.deepEqual(result.confirmed, []);
  assert.deepEqual(net.requests, ['/']);
});

test('evaluation reports allow only distinct verified positions up to the limit', async t => {
  const { net, app, preview, allow, root } = setup(t);
  const clause = "script-src 'unsafe-inline' https:";
  const repeat = 'for(let i=0;i<2;i++){' + caughtEvaluation + '}';
  const parent = '/screened-parent.js';
  const source = '<script defer src="' + parent + '"></script>';
  net.scripts = { [parent]: { headers: { 'content-type': 'text/javascript' }, body: repeat } };
  net.article = '<h1>Exhibits</h1>';
  for (const [comparison, markup, extra] of [
    ['same', setupScript(repeat)],
    ['same', setupScript(caughtEvaluation), clause],
    ['same', setupScript(caughtEvaluation), clause + ', ' + clause],
    ['different', setupScript(caughtEvaluation.repeat(2))],
    ['same', source],
    ['limit', setupScript(caughtEvaluation) + source],
    ['limit', setupScript(caughtEvaluation.repeat(3))],
    ['different', setupScript(caughtEvaluation) + setupScript(caughtEvaluation)],
    ['source', setupScript(repeat + '\n//# sourceURL=' + start + '\n')],
  ]) {
    net.headers = extra ? { 'content-security-policy': extra } : {};
    net.body = exhibits + markup;
    const visit = await preview(headerLink);
    const stopped = await allow(visit);
    await assert.rejects(allow(visit));
    if (comparison === 'different') {
      assert.equal(stopped.status, 'complete');
      assert.equal(stopped.blockedEvaluation, 2);
      assert.deepEqual(net.requests.splice(0), ['/', '/article']);
      continue;
    }
    assert.equal(stopped.boundary, 'evaluation');
    assert.equal(stopped.evaluationRule, comparison === 'same' ? 'repeated' : comparison);
    assert.equal(stopped.evaluationReports, comparison === 'same' ? comparison : undefined);
    assert.equal(stopped.stoppedAt.line, 1);
    assert.deepEqual(stopped.confirmed, []);
    assert.equal(stopped.approve, undefined);
    assert.deepEqual(net.requests.splice(0), markup.includes(source) ? ['/', parent] : ['/']);
  }
  assert.deepEqual((await app('home')).saved, []);
  for (const path of readdirSync(root, { recursive: true }).filter(p => p.endsWith('.json'))) {
    assert.doesNotMatch(readFileSync(join(root, path), 'utf8'),
      /screened-parent|sourceURL|script-src|scriptId|lineNumber|columnNumber|originalPolicy|new Function/);
  }
});

test('blocked evaluation recovery requires the same ordered positions in fresh ZIPs with identical script bytes', async t => {
  const { net, app, root, explore } = setup(t);
  const markup = order => exhibits + '<script defer data-order="' + order + '" src="/positions.js"></script>';
  const body = 'const actions = [() => {' + caughtEvaluation + '}, () => {' + caughtEvaluation +
    '}, () => {' + caughtEvaluation + '}];for(const n of document.querySelector("script").dataset.order) actions[n]();';
  net.scripts = { '/positions.js': { headers: { 'content-type': 'text/javascript' }, body } };
  net.article = '<h1>Exhibits</h1>';
  net.body = markup('01');
  const result = await explore(headerLink);
  assert.equal(result.blockedEvaluation, 2);
  const saved = await app('approve', { token: result.approve });
  const { plan } = JSON.parse(readFileSync(join(root, readdirSync(root).find(f => f.startsWith('d-')))));
  assert.equal(plan.evaluationPolicy, 3);
  assert.throws(() => render({ ...plan, evaluationPolicy: 2 }));
  assert.throws(() => render({ ...plan, evaluationDigests: undefined }));
  const [one, two] = plan.evaluationDigests;
  assert.notEqual(one, two);
  for (const invalid of [[], [one, one], [two, 'bad'], [one, two, 'f'.repeat(64)], null, [one, undefined]]) {
    assert.throws(() => render({ ...plan, evaluationDigests: invalid }));
  }
  assert.throws(() => render({ ...plan, evaluationDigest: one }));
  for (const order of ['01', '10', '0', '02', '00', '012', '', 'policy', 'signal']) {
    const { cwd } = await extract(t, app, await app('export', saved));
    assert.match(readFileSync(join(cwd, 'README.txt'), 'utf8'), /verify both blocks in order/);
    // Keep the same two calls but change an unrelated site restriction.
    const files = order === 'policy' ? { ...net.scripts, '/': { headers: { 'content-security-policy': "object-src 'none'" } } } : net.scripts;
    const first = order === 'signal'
      ? setupScript('addEventListener("securitypolicyviolation",e=>e.stopImmediatePropagation(),true)') + markup('01')
      : markup(order === 'policy' ? '01' : order);
    simulateDocuments(cwd, first, net.article, false, {}, files);
    if (order === '01') assert.equal((await replayExtraction(cwd)).unassisted.outcome, 'completed');
    else await assert.rejects(replayExtraction(cwd), { code: 1, stdout: /^indeterminate / }, order);
  }
});

// #328. A combined revision must preserve the route and both independent
// browser checks. The original and edited controls coexist.
const pairedEdit = 'Instead of picking Compact pick Wide, and instead of Proceed as the last step, activate close';
const pairedBrief = [headerLink, sideLink, choose, closeBrief].join('\n');
const wide = '<label><input type="radio" name="mode">Wide</label>';
const otherClose = '<button type="button" commandfor="help" command="close">Close</button>';
const pairedPage = '<h1>Calendar Dialog</h1>' + density(radio + wide) +
  nativeModal.replace(nativeClose, nativeClose + otherClose);

async function originalPair(t) {
  const host = setup(t);
  const { net, app, explore } = host;
  net.body = exhibits;
  net.article = '<h1>Exhibits</h1>' + sidebar(calendar);
  net.scripts = { '/calendar': { body: pairedPage } };
  const first = await explore(pairedBrief);
  assert.equal(first.status, 'complete');
  const original = await app('approve', { token: first.approve });
  net.requests.length = net.lookups.length = 0;
  const edit = request => app('revise', { key: original.key, request });
  return { ...host, original, first, edit };
}

test('paired edit rechecks both replacements before offering a linked revision and fresh ZIPs', async t => {
  const { net, app, root, first, original, edit, allow } = await originalPair(t);
  const preview = await edit(pairedEdit);
  assert.deepEqual(net.lookups, []);
  assert.equal(preview.problem, undefined);
  assert.deepEqual(preview.tasks, pairedBrief.replace('Compact', 'Wide').replace('Proceed', 'close').split('\n'));
  assert.equal(preview.stop, first.stop);
  assert.deepEqual(preview.forbid, first.forbid);
  const revised = await allow(preview);
  assert.equal(revised.status, 'complete', JSON.stringify({ reason: revised.reason, at: revised.stoppedAt?.line }));
  const expected = structuredClone(first.confirmed);
  expected[2].control.name = 'Wide';
  expected[4].control.name = 'Close';
  assert.deepEqual(revised.confirmed, expected);
  assert.deepEqual(net.requests, ['/', '/article', '/calendar']);
  await assert.rejects(allow(preview));
  assert.match(revised.changes.join(' '), /Step 3.*Compact.*Wide.*Step 5.*Proceed.*Close/);
  const updated = await app('approve', { token: revised.approve });
  assert.equal(updated.revision, 2);
  await assert.rejects(edit(pairedEdit), /latest revision/);
  const fresh = workspace(root);
  t.after(fresh.close);
  assert.deepEqual(fresh.handoff(updated.key).journey, { ...fresh.handoff(original.key).journey, revision: 2 });
  for (const version of [original, updated]) {
    assert.deepEqual((await fresh('open', version)).steps, version.steps);
    const preview = await fresh('export', version);
    assert.match(preview.filename, new RegExp('revision-' + version.revision + '-'));
    const { cwd, contents } = await extract(t, fresh, preview);
    assert(!contents.includes(pairedEdit));
    const { plan } = JSON.parse(readFileSync(join(cwd, 'replay.json')));
    assert.deepEqual(plan.steps.map(step => step.control.name),
      (version === original ? first : revised).confirmed.map(step => step.control.name));
    simulateDocuments(cwd, net.body, net.article, false, {}, net.scripts);
    const replay = await replayExtraction(cwd);
    assert.equal(replay.unassisted.outcome, 'completed');
    assert.deepEqual(replay.unassisted.confirmed, plan.steps.map(step => step.path));
  }
});

test('paired edit rejects a partial match, an extra action or a changed restriction before lookup', async t => {
  const { app, edit, allow, net } = await originalPair(t);
  for (const request of [
    pairedEdit.replace('Compact', 'Wrong'), pairedEdit.replace('Wide', 'compact'),
    pairedEdit.replace('Proceed', 'Other'), pairedEdit.replace('close', 'Proceed'),
    pairedEdit.replace('Wide', 'Wide or Tall'),
    pairedEdit.replace('close', 'Confirm'), pairedEdit.replace('activate close', 'submit'),
    pairedEdit + ' then click Done', pairedEdit + ' and still cancel', pairedEdit + '\nNever submit',
    pairedEdit.replace(', and', ' and').replace('as the last step', 'in another dialog')
  ]) await assert.rejects(edit(request), { field: 'change' }, request);
  const forbidden = await edit(pairedEdit.replace('Wide', 'Submit'));
  assert.equal(forbidden.problem, 'permission');
  assert.equal((await allow(forbidden)).reason, 'permission');
  const choiceOnly = await edit('Instead of choosing Compact select Wide.');
  assert.deepEqual(choiceOnly.tasks, pairedBrief.replace('Compact', 'Wide').split('\n'));
  const declined = await edit(pairedEdit);
  assert.equal((await app('explorestop', { id: declined.id })).reason, 'cancelled');
  await assert.rejects(allow(declined));
  t.mock.timers.enable({ apis: ['Date'] });
  const expired = await edit(pairedEdit);
  t.mock.timers.tick(300001);
  assert.equal((await allow(expired)).reason, 'expired');
  assert.deepEqual(net.lookups, []);
});

test('paired edit stops on changed scope, role, missing or ambiguous replacements and unsafe commands', async t => {
  const { net, app, edit, original, allow } = await originalPair(t);
  for (const [body, count] of [
    [pairedPage.replace(wide, '') + wide, 2], [pairedPage.replace(wide, wide.repeat(2)), 2],
    [pairedPage.replace(wide, wide.replace('radio', 'checkbox')), 2],
    [pairedPage.replaceAll('h2', 'h3'), 2], [pairedPage.replace('Guide notes', 'Other notes'), 3],
    [pairedPage.replace(otherClose, '') + otherClose, 4], [pairedPage.replace(otherClose, otherClose.repeat(2)), 4],
    [pairedPage.replace(otherClose, otherClose.replace('command="close"', 'command="request-close"')), 4]
  ]) {
    net.scripts['/calendar'].body = body;
    const result = await allow(await edit(pairedEdit));
    assert.equal(result.status, 'interrupted', result.reason);
    assert.equal(result.confirmed.length, count, result.reason);
    assert.equal(result.approve, undefined);
  }
  assert.deepEqual((await app('open', original)).steps, original.steps);
});

test('paired edit ZIPs stop at a missing target even when the other version still works', async t => {
  const { net, app, edit, allow, original, first } = await originalPair(t);
  const revised = await allow(await edit(pairedEdit));
  const saved = await app('approve', { token: revised.approve });
  for (const [version, result, option, button] of [[original, first, radio, nativeClose], [saved, revised, wide, otherClose]]) {
    for (const [missing, count] of [[option, 2], [button, 4]]) {
      const { cwd } = await extract(t, app, await app('export', version));
      simulateDocuments(cwd, net.body, net.article, false, {}, { '/calendar': { body: pairedPage.replace(missing, '') } });
      await assert.rejects(replayExtraction(cwd), { code: 1, stdout: /^indeterminate / });
      assert.deepEqual(replayResult(cwd).unassisted.confirmed, result.confirmed.slice(0, count).map(s => s.path));
    }
  }
});

test('paired edit keeps a stopping rule that names the original choice', async t => {
  const { net, app, explore } = setup(t);
  net.body = density(radio + wide);
  const first = await explore(choose + '\n' + selectionStop);
  const { key } = await app('approve', { token: first.approve });
  net.lookups.length = 0;
  for (const request of ['Instead of picking Compact pick Wide', 'Select Wide instead of Compact']) {
    await assert.rejects(app('revise', { key, request }), { message: /stopping rule names/, field: 'change', step: 1 });
  }
  assert.deepEqual(net.lookups, []);
});

test('two-line edit binds each new target to the saved control and keeps both lines on restart', async t => {
  const { app, net, root, allow, original, edit } = await originalPair(t);
  const selection = 'Select the radio button "Wide" instead of "Compact"';
  const dismissal = 'Stop by activating Close instead of Proceed';
  const request = selection + '\n' + dismissal;
  const preview = await edit(request);
  assert.deepEqual(preview.tasks, pairedBrief.replace('Compact', 'Wide').replace('Proceed', 'Close').split('\n'));
  assert.deepEqual(net.lookups, []);
  const result = await allow(preview);
  assert.equal(result.status, 'complete');
  assert.deepEqual(result.confirmed.map(step => step.check), ['destination', 'destination', 'selected', 'dialog', 'dismiss']);
  const next = await app('approve', { token: result.approve });
  const fresh = workspace(root);
  t.after(fresh.close);
  assert.deepEqual((await fresh('open', original)).steps, original.steps);
  assert.deepEqual((await fresh('open', next)).steps, next.steps);
  const folder = join(root, 'next-' + original.key);
  const record = JSON.parse(readFileSync(join(folder, readdirSync(folder).find(name => name.startsWith('d-')))));
  assert.equal(record.source.edit.request, request);
  assert.deepEqual(record.draft.clarifications, [selection, dismissal].map(line => 'Requested change — ' + line));
  const { cwd, contents } = await extract(t, fresh, await fresh('export', next));
  assert(!contents.includes(selection) && !contents.includes(dismissal));
  const { plan } = JSON.parse(readFileSync(join(cwd, 'replay.json')));
  assert.deepEqual(plan.steps.map(s => s.control.name), result.confirmed.map(s => s.control.name));
  simulateDocuments(cwd, net.body, net.article, false, {}, net.scripts);
  assert.deepEqual((await replayExtraction(cwd)).unassisted.confirmed, plan.steps.map(s => s.path));
});

test('two-line edit refuses unrelated targets and extra instructions before any lookup', async t => {
  const { net, edit } = await originalPair(t);
  const choice = 'Choose “Wide” instead of “Compact”.';
  const end = 'Activate “Close” instead of “Proceed”.';
  for (const [request, step] of [
    ['Select Wide instead of', 1], [choice.replace('Wide', 'Submit') + '\n' + end, 1],
    [choice.replace('Choose', 'Select the tab') + '\n' + end, 1],
    [choice.replace('Compact', 'Tall') + '\n' + end, 1],
    [choice.replace('Wide', 'Wide or Tall') + '\n' + end, 1],
    [choice + '\n' + end.replace('Proceed', 'Other'), 2],
    [choice + '\n' + end.replace('Close', 'Submit'), 2],
    [choice + '\nStop when Done is selected', 2], [choice + '\n.', 2],
    [choice + '\nStop by activating Close instead of Proceed and open News', 2],
    [choice + '\n' + end + '\nOpen News', 3]
  ]) await assert.rejects(edit(request), { field: 'change', step }, request);
  const preview = await edit(choice + '\r\n' + end);
  assert.deepEqual(preview.tasks, pairedBrief.replace('Compact', 'Wide').replace('Proceed', 'Close').split('\n'));
  assert.deepEqual(net.lookups, []);
});

for (const [verb, input, control] of [
  ['Focus on', 'focus', '<button type="button">Poetry</button>'],
  ['Hover over', 'hover', '<a href="/article">Poetry</a>'],
]) test('sidebar ' + input + ' keeps the landmark and never activates a matching target', async t => {
  const { net, app, preview, allow, explore } = setup(t);
  const request = verb + ' Poetry in the sidebar';
  const outside = '<main>' + control + '<button type="button">Poetry in the sidebar</button></main>';
  const side = '<aside aria-label="Subjects">' + control + '</aside>';
  const page = side + outside;
  const review = await preview(request);
  assert.equal(review.problem, undefined);
  assert.equal(review.remaining[0].name, 'Poetry');
  assert.equal(review.remaining[0].kind, input);
  assert.deepEqual(review.remaining[0].navigation, { area: 'sidebar' });
  assert.deepEqual(net.lookups, []);
  net.body = page;
  const result = await allow(review);
  assert.equal(result.status, 'complete', result.reason);
  const [step] = result.confirmed;
  assert.equal(step.control.name, 'Poetry');
  assert.equal(step.input, input);
  assert.equal(step.check, input);
  assert.deepEqual(step.scopePath, [{ role: 'complementary', name: 'Subjects' }]);
  assert.deepEqual(net.requests, ['/']);
  const saved = await app('approve', { token: result.approve });
  assert.deepEqual(app.handoff(saved.key).steps[0].scopePath, step.scopePath);
  assert.match(saved.steps[0].instruction, /“Poetry” in the sidebar/);
  const conflicts = [outside, page + sidebar(control), page + sidebar('<label><input type="checkbox">Poetry</label>')];
  for (const body of [page, page.replace('Subjects', 'Changed'), ...conflicts]) {
    const { cwd } = await extract(t, app, await app('export', saved));
    simulateDocuments(cwd, body, net.article);
    if (body === page) {
      const { plan } = JSON.parse(readFileSync(join(cwd, 'replay.json')));
      const [item] = plan.steps;
      assert.deepEqual(item.navigation, { area: 'sidebar' });
      for (const invalid of [{ input: 'click' }, { navigation: { area: 'sidebar', section: 'Other' } },
        { scopePath: [{ role: 'main', name: 'Subjects' }] }]) {
        assert.throws(() => render({ ...plan, steps: [{ ...item, ...invalid }] }));
      }
      const log = await replayExtraction(cwd);
      assert.deepEqual(log.unassisted.confirmed, [step.path]);
      assert.equal(log.requests, 1);
    } else {
      await assert.rejects(replayExtraction(cwd), { code: 1, stdout: /^indeterminate / });
      assert.deepEqual(replayResult(cwd).unassisted.confirmed, []);
    }
  }
  for (const body of conflicts) {
    net.body = body;
    const denied = await explore(request);
    assert.equal(denied.status, 'interrupted');
    assert.deepEqual(denied.confirmed, []);
    assert.equal(denied.approve, undefined);
  }
  assert(net.requests.every(path => path === '/'));
});

test('sidebar review preserves literal labels, order and limits without assigning a different operation', async t => {
  const { preview, net } = setup(t);
  const literal = await preview('Focus on “Poetry in the sidebar”');
  assert.equal(literal.remaining[0].name, 'Poetry in the sidebar');
  assert.equal(literal.remaining[0].navigation, undefined);
  for (const name of ['Poetry in the sidebar today', 'Poetry under Guides in the sidebar']) {
    const view = await preview('Focus on “' + name + '”');
    assert.equal(view.problem, undefined);
    assert.equal(view.remaining[0].name, name);
    assert.equal(view.remaining[0].section, undefined);
    assert.equal(view.remaining[0].navigation, undefined);
  }
  for (const [line, name] of [
    ['Hover over “Poetry in the sidebar” in the sidebar', 'Poetry in the sidebar'],
    ['Focus on Poetry in the  sidebar', 'Poetry'],
    ['Hover over Poetry in  the side bar', 'Poetry'],
    ['Focus on "Poetry in the sidebar today" within the sidebar', 'Poetry in the sidebar today']
  ]) {
    const view = await preview(line);
    assert.equal(view.problem, undefined, line);
    assert.equal(view.remaining[0].name, name);
    assert.deepEqual(view.remaining[0].navigation, { area: 'sidebar' });
  }
  const next = await preview('Open Library\nHover over "Poetry" in the sidebar\nNever submit');
  assert.deepEqual(next.remaining.map(item => item.kind), ['open', 'hover']);
  assert.equal(next.remaining[1].name, 'Poetry');
  assert.deepEqual(next.forbid, ['Submit']);
  for (const invalid of ['Focus on in the sidebar', 'Hover over in the sidebar', 'Activate Poetry in the sidebar',
    'Activate Poetry in the  sidebar', 'Focus on Poetry under Guides in the sidebar',
    'Hover over Poetry in the sidebar under Guides', 'Focus on Poetry in the top nav in the sidebar']) {
    assert.equal((await preview(invalid)).problem, 'sidebar', invalid);
  }
  assert.deepEqual(net.lookups, []);
});

const articleBrief = 'Go to Guides, find Alpine Trails and open the article.';

test('a named article keeps its title, source line and limits without inventing a search', async t => {
  const { net, preview, allow } = setup(t);
  const review = await preview(articleBrief + ' Never submit.');
  assert.equal(review.problem, undefined);
  assert.deepEqual(review.tasks, [articleBrief + ' Never submit.']);
  assert.deepEqual(review.remaining.map(s => [s.kind, s.name, s.navigation.area, s.line, s.wording]), [
    ['link', 'Guides', 'page', 1, 'Go to Guides'],
    ['link', 'Alpine Trails', 'page', 1, 'find Alpine Trails and open the article']
  ]);
  assert.deepEqual(review.forbid, ['Submit']);
  const separate = await preview('Go to Guides\nFind “Alpine Trails” and open the article. Stop when the article opens.');
  assert.equal(separate.problem, undefined);
  assert.equal(separate.remaining[1].line, 2);
  assert.equal(separate.remaining[1].name, 'Alpine Trails');
  assert.equal(separate.remaining[1].endpoint, 'article');
  for (const target of ['Alpine Trails or Forest Trails', 'it', 'the first result', 'Checkout',
    'Alpine Trails under News', 'Alpine Trails then submit', 'https://other.example.org/']) {
    const blocked = await preview(articleBrief.replace('Alpine Trails', target));
    assert.ok(blocked.problem, target);
    assert.equal((await allow(blocked)).status, 'interrupted', target);
  }
  for (const text of [articleBrief + ' Never open Alpine Trails.', 'Go to Guides, find and open the article.',
    'Go to Guides, find Alpine Trails.', 'Go to Guides, never find Alpine Trails and open the article.']) {
    const blocked = await preview(text);
    assert.ok(blocked.problem, text);
    assert.equal((await allow(blocked)).status, 'interrupted', text);
  }
  assert.deepEqual(net.lookups, []);
});

test('a named article and its revision require independent link and destination evidence in fresh ZIPs', async t => {
  const { net, app, explore, allow } = setup(t);
  net.body = '<h1>Home</h1><a href="/article">Guides</a>';
  net.article = '<h1>Guides</h1><a href="/alpine">Alpine Trails</a><a href="/forest">Forest Trails</a>';
  net.scripts = { '/alpine': { body: '<h1>Alpine Trails</h1>' }, '/forest': { body: '<h1>Forest Trails</h1>' } };
  const first = await explore(articleBrief);
  assert.equal(first.status, 'complete', first.reason);
  assert.deepEqual(net.requests, ['/', '/article', '/alpine']);
  const original = await app('approve', { token: first.approve });
  const change = await app('revise', { key: original.key, request: 'Open Forest Trails instead' });
  assert.deepEqual(change.tasks, [articleBrief.replace('Alpine', 'Forest')]);
  const next = await allow(change);
  assert.equal(next.status, 'complete', next.reason);
  const revised = await app('approve', { token: next.approve });
  assert.equal(revised.revision, 2);
  for (const [version, name] of [[original, 'Alpine Trails'], [revised, 'Forest Trails']]) {
    assert.deepEqual(app.handoff(version.key).steps.map(s => s.control.name), ['Guides', name]);
    const { cwd } = await extract(t, app, await app('export', version));
    simulateDocuments(cwd, net.body, net.article, false, {}, net.scripts);
    const run = await replayExtraction(cwd);
    assert.equal(run.unassisted.outcome, 'completed');
    assert.equal(run.unassisted.confirmed.length, 2);
  }
  const { cwd } = await extract(t, app, await app('export', original));
  simulateDocuments(cwd, net.body, net.article, false, {}, { '/alpine': { body: '<h1>Other</h1>' } });
  await assert.rejects(replayExtraction(cwd));
  assert.equal(replayResult(cwd).unassisted.confirmed.length, 1);
  for (const page of [net.article + '<button type="button">Alpine Trails</button>',
    net.article.replace('Alpine Trails', 'Alpine Trails cover')]) {
    net.article = page;
    net.requests.length = 0;
    const stopped = await explore(articleBrief);
    assert.equal(stopped.status, 'interrupted');
    assert.equal(stopped.approve, undefined);
    assert.deepEqual(net.requests, ['/', '/article']);
  }
});

test('a named page link preserves the entire brief and cannot supply an address or invent a scope', async t => {
  const { net, preview, allow } = setup(t);
  const request = 'Go to Exhibits, activate Arctic, open the Polar Guide, then expand Habitat.';
  const review = await preview(request + ' Never submit.');
  assert.equal(review.problem, undefined);
  assert.deepEqual(review.remaining.map(({ kind, name }) => [kind, name]),
    [['link', 'Exhibits'], ['open', 'Arctic'], ['open', 'Polar Guide'], ['expand', 'Habitat']]);
  assert.deepEqual(review.remaining[0].navigation, { area: 'page' });
  assert.deepEqual(review.forbid, ['Submit']);
  assert.equal(review.evaluationPolicy, undefined);
  const next = await preview('Go to ' + start + '\nOpen Library\nPlease go to “City parks”\nStop when its main heading appears');
  assert.equal(next.problem, undefined);
  assert.equal(next.remaining[1].name, 'City parks');
  assert.equal(next.remaining[1].endpoint, 'heading');
  assert.equal(next.remaining[1].navigation.area, 'page');
  for (const target of ['other.example.org', 'http://example.org', 'https://other.example.org/', '//library', 'localhost',
    '127.0.0.1', '0x7f000001', '/another', 'Exhibits?x=1', 'News#start', 'Exhibits button', 'Exhibits or News',
    'Exhibits on the left', 'Exhibits under Guides', 'Exhibits via sidebar', 'Exhibits by hovering',
    'Account', 'Exhibits. Never follow Exhibits', 'Exhibits, activate Submit']) {
    const blocked = await preview('Go to ' + target);
    assert.ok(blocked.problem, target);
    assert.equal((await allow(blocked)).status, 'interrupted', target);
  }
  assert.deepEqual(net.lookups, []);
});

test('a named page link requires unique evidence through a fresh ZIP and changed pages stop', async t => {
  const { net, app, preview, allow, explore } = setup(t);
  net.body = exhibits;
  net.article = '<h1>Exhibits</h1>';
  const request = 'Go to Exhibits';
  const review = await preview(request);
  assert.equal(review.problem, undefined);
  assert.deepEqual(net.lookups, []);
  const result = await allow(review);
  assert.equal(result.status, 'complete', result.reason);
  assert.equal(result.confirmed[0].check, 'destination');
  assert.deepEqual(result.confirmed[0].navigation, { area: 'page' });
  assert.deepEqual(net.requests, ['/', '/article']);
  const saved = await app('approve', { token: result.approve });
  const duplicate = exhibits + '<footer><a href="/other">EXHIBITS</a></footer>';
  const conflict = exhibits + '<main><button type="button">Exhibits</button></main>';
  const other = exhibits.replace('/article', '/other');
  const changed = exhibits.replace('Primary', 'Secondary');
  for (const [body, title] of [[exhibits, net.article], [duplicate], [conflict], [other], [changed],
    [exhibits, '<h1>Unrelated</h1>']]) {
    const { cwd } = await extract(t, app, await app('export', saved));
    simulateDocuments(cwd, body, title ?? net.article);
    if (body === exhibits && title === net.article) {
      const run = await replayExtraction(cwd);
      assert.equal(run.unassisted.outcome, 'completed');
      assert.equal(run.unassisted.confirmed.length, 1);
    } else {
      await assert.rejects(replayExtraction(cwd));
      assert.deepEqual(replayResult(cwd).unassisted.confirmed, []);
    }
  }
  for (const body of [duplicate, conflict, exhibits.replace('href', 'aria-expanded="false" href'),
    exhibits.replace('/article', '/checkout'), exhibits.replace('/article', 'https://elsewhere.example.org/'),
    '<button type="button" aria-expanded="false">Exhibits</button>', exhibits.replace('Exhibits', 'Exhibits cover')]) {
    net.body = body;
    net.requests.length = 0;
    const stopped = await explore(request);
    assert.equal(stopped.status, 'interrupted', body);
    assert.equal(stopped.approve, undefined);
    assert.deepEqual(net.requests, ['/']);
  }
});

const panelRequest = 'Expand Billing history';
const panelExample = '<h1>Archive</h1><h2><button type="button" id="toggle" aria-expanded="false" aria-controls="panel" ' +
  'onclick="this.ariaExpanded=\'true\';panel.hidden=false">Billing history</button></h2>' +
  '<div role="region" aria-labelledby="toggle" id="panel" hidden>Past statements</div>';

test('terminal disclosure requires a final explicit expansion and keeps other protections', async t => {
  const { net, preview, allow } = setup(t);
  const review = await preview('Go to Exhibits, activate Arctic, open the Polar Guide, then expand Billing history.');
  assert.equal(review.problem, undefined);
  assert.deepEqual(review.remaining.map(s => s.kind), ['link', 'open', 'open', 'expand']);
  assert.equal(review.remaining.at(-1).sealedPanel, true);
  for (const text of ['Activate Billing history', 'Open Billing history', 'Follow Billing history',
    'Expand payment', 'Expand Billing', 'Expand Billing subscription', 'Expand Billing update',
    'Expand Billing details and submit', 'Expand Billing history under Orders', 'Expand Account',
    panelRequest + '. Open News', panelRequest + '. Never open Billing history', 'Open Billing history menu',
    'Activate Billing history button', 'Expand Submit billing history', 'Activate payment then ' + panelRequest]) {
    const refused = await preview(text);
    assert.ok(refused.problem, text);
    assert.equal((await allow(refused)).status, 'interrupted');
  }
  assert.deepEqual(net.lookups, []);
});

test('terminal disclosure pins the collapsed button and its labelled panel through ZIP replay', async t => {
  const { net, app, explore, root } = setup(t);
  net.body = '<a href="/article">Archive</a>';
  net.article = panelExample;
  const result = await explore('Go to Archive, then expand Billing history.');
  assert.equal(result.status, 'complete', result.reason);
  const last = result.confirmed.at(-1);
  assert.equal(last.check, 'disclosure');
  assert.match(last.sealedPanel, /^[0-9a-f]{64}$/);
  assert.deepEqual(net.requests, ['/', '/article']);
  const saved = await app('approve', { token: result.approve });
  const {plan} = JSON.parse(readFileSync(join(root, readdirSync(root).find(f => f.startsWith('d-')))));
  const wrong = structuredClone(plan);
  delete wrong.steps.at(-1).sealedPanel;
  assert.throws(() => render(wrong));
  const earlier = structuredClone(plan);
  earlier.steps.reverse();
  assert.throws(() => render(earlier));
  for (const doc of [panelExample, panelExample.replaceAll('toggle', 'other'),
    panelExample.replace('role="region"', ''), panelExample.replace('panel.hidden=false', ''),
    panelExample.replace('type="button"', 'type="submit"'),
    panelExample.replace('panel.hidden=false', 'panel.hidden=false;location.href=\'/other\'')]) {
    const { cwd } = await extract(t, app, await app('export', saved));
    simulateDocuments(cwd, net.body, doc);
    if (doc === panelExample) {
      const replay = await replayExtraction(cwd);
      assert.equal(replay.unassisted.outcome, 'completed');
      assert.equal(replay.requests, 2);
      assert.equal(replay.modelCalls, 0);
    } else {
      await assert.rejects(replayExtraction(cwd));
      const stopped = replayResult(cwd);
      assert.equal(stopped.unassisted.confirmed.length, 1);
      assert.equal(stopped.requests, 2);
    }
  }
});

test('terminal disclosure accepts an allowed starting redirect through fresh ZIP replay', async t => {
  const { net, app, explore } = setup(t);
  function redirect(state) {
    state.onRequest = () => {
      const first = state.requests.length === 1;
      state.status = first ? 302 : 200;
      state.headers = first ? { location: 'https://www.field-station.example.org/' } : {};
    };
  }
  redirect(net);
  net.body = panelExample.replace('Billing history', '<span>Billing history</span>');
  const result = await explore(panelRequest);
  assert.equal(result.status, 'complete', result.reason);
  const saved = await app('approve', { token: result.approve });
  const { cwd } = await extract(t, app, await app('export', saved));
  simulateDocuments(cwd, net.body, '');
  writeFileSync(join(cwd, 'playwright.config.mjs'), '\n(' + redirect.toString() + ')(state);\n', { flag: 'a' });
  const replay = await replayExtraction(cwd);
  assert.equal(replay.unassisted.outcome, 'completed');
  assert.equal(replay.requests, 2);
});

test('terminal disclosure requires visible nested label and result text', async t => {
  const { net, explore } = setup(t);
  const results = [];
  for (const text of ['Billing history', 'Past statements']) {
    net.body = panelExample.replace(text, '<span style="opacity:0">' + text + '</span>');
    results.push((await explore(panelRequest)).status);
  }
  assert.deepEqual(results, ['interrupted', 'interrupted']);
});

test('terminal disclosure stops on missing proof, competing controls, form actions and unexpected requests', async t => {
  const { net, explore } = setup(t);
  const change = code => panelExample.replace('panel.hidden=false', 'panel.hidden=false;' + code);
  for (const body of [panelExample.replace('aria-expanded="false"', 'aria-expanded="true"'),
    panelExample.replace('type="button"', 'type="submit"'), panelExample.replace(' hidden', ''),
    panelExample.replace('id="panel"', 'id="wrong"'), panelExample.replace('aria-labelledby="toggle"', ''),
    panelExample.replace('aria-controls="panel"', 'aria-controls="panel other"'),
    panelExample.replace('Past statements', ''), panelExample.replace('panel.hidden=false', ''),
    panelExample.replace('Billing history', '<span aria-hidden="true">Pay</span>Billing history'),
    panelExample + '<a href="/article">Billing history</a>', panelExample + '<div id="panel"></div>',
    '<a href="/checkout">Billing history</a>', '<form>' + change('this.form.requestSubmit()') + '</form>',
    change("location.href='/checkout'"), change("fetch('/more')"),
    change("document.head.appendChild(Object.assign(document.createElement('link'),{rel:'stylesheet',href:'/more.css'}))"),
    change('panel.replaceWith(panel.cloneNode(true))'), change('this.replaceWith(this.cloneNode(true))')]) {
    net.requests.length = 0;
    net.body = body;
    const result = await explore(panelRequest);
    assert.equal(result.status, 'interrupted', body);
    assert.deepEqual(result.confirmed, []);
    assert.equal(result.approve, undefined);
    assert.deepEqual(net.requests, ['/'], body);
  }
});

test('terminal disclosure refuses transparent controls and a second owner after activation', async t => {
  const { net, explore } = setup(t);
  const results = [];
  for (const body of [panelExample.replace('<button', '<button style="opacity:0"'),
    panelExample.replace('panel.hidden=false', 'panel.hidden=false;second.setAttribute(\'aria-controls\',\'panel\')') +
      '<button id="second" type="button">Other</button>']) {
    net.body = body;
    results.push((await explore(panelRequest)).status);
  }
  assert.deepEqual(results, ['interrupted', 'interrupted']);
});

for (const stage of ['lookup', 'connection']) test('terminal disclosure cannot be armed during an outstanding ' + stage, { timeout: 12000 }, async t => {
  const net = transport(t.mock);
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ offline: true, serviceWorkers: 'block', acceptDownloads: false });
  net.body = panelExample;
  const guard = await protectInteractive(page, start, { blockedRequests: 0 });
  await page.goto(await guard.begin());
  guard.confirm();
  const pending = Promise.withResolvers();
  const held = Promise.withResolvers();
  t.after(() => held.resolve([]));
  if (stage === 'lookup') {
    t.mock.method(dns, 'lookup', async () => {
      pending.resolve();
      return held.promise;
    });
  } else {
    Object.defineProperty(net, 'connecting', { get() { pending.resolve(); return '/held.js'; } });
  }
  await page.evaluate(() => {
    const script = document.createElement('script');
    script.src = '/held.js';
    document.head.appendChild(script);
  });
  await pending.promise;
  const control = { role: 'button', name: 'Billing history' };
  const target = page.getByRole(control.role, { name: control.name, exact: true });
  await assert.rejects(prepareInteractive(page, target, { control, input: 'click', check: 'disclosure', sealedPanel: true }));
  assert.equal(await target.getAttribute('aria-expanded'), 'false');
  guard.stop();
  held.resolve([{ address: net.answers[0], family: 4 }]);
  await page.context().close();
  assert.equal(net.connections.length, stage === 'lookup' ? 1 : 2);
  assert.deepEqual(net.requests, ['/']);
});

const nextPanel = panelExample.slice(panelExample.indexOf('<h2>')).replaceAll('toggle', 'indexButton')
  .replaceAll('panel', 'records').replace('Billing history', 'Public records');

async function savedPanel(t) {
  const owner = setup(t);
  const { net, app, explore } = owner;
  net.body = '<a href="/article">Archive</a>';
  net.article = panelExample + nextPanel;
  const first = await explore('Go to Archive, then expand Billing history. Never open Private records.');
  assert.equal(first.status, 'complete', first.reason);
  const original = await app('approve', { token: first.approve });
  net.requests.length = net.lookups.length = 0;
  return { ...owner, original, first, edit: request => app('revise', { key: original.key, request }) };
}

test('section edit keeps the block on requests and checks a fresh pair in both ZIPs', async t => {
  const { net, app, root, original, edit, first, allow } = await savedPanel(t);
  for (const request of ['Expand Public records instead', 'Change Billing history to Public records']) {
    const review = await edit(request);
    assert.equal(review.remaining.at(-1).sealedPanel, true);
    await app('explorestop', { id: review.id });
    await assert.rejects(allow(review));
  }
  const review = await edit('Expand “Public records” instead of “Billing history”.');
  assert.deepEqual(net.lookups, []);
  assert.deepEqual(review.forbid, first.forbid);
  assert.deepEqual(review.remaining.map(s => s.name), ['Archive', 'Public records']);
  assert.equal(review.remaining.at(-1).sealedPanel, true);
  const next = await allow(review);
  assert.equal(next.status, 'complete', next.reason);
  assert.deepEqual(next.confirmed[0], first.confirmed[0]);
  assert.match(next.confirmed.at(-1).sealedPanel, /^[a-f0-9]{64}$/);
  assert.notEqual(next.confirmed.at(-1).sealedPanel, first.confirmed.at(-1).sealedPanel);
  assert.match(next.changes.join(' '), /Billing history.*Public records/);
  const revised = await app('approve', { token: next.approve });
  await assert.rejects(allow(review));
  const fresh = workspace(root, { allowDiscovery: true });
  t.after(fresh.close);
  assert.deepEqual(fresh.handoff(revised.key).journey, { ...fresh.handoff(original.key).journey, revision: 2 });
  assert.deepEqual(net.requests, ['/', '/article']);
  for (const version of [original, revised]) {
    assert.deepEqual((await fresh('open', version)).steps, version.steps);
    for (const changed of [false, true]) {
      const { cwd } = await extract(t, fresh, await fresh('export', version));
      simulateDocuments(cwd, net.body, changed ? net.article.replaceAll('toggle', 'old').replaceAll('indexButton', 'new') : net.article);
      if (!changed) {
        const result = await replayExtraction(cwd);
        assert.equal(result.unassisted.outcome, 'completed');
        assert.equal(result.requests, 2);
      } else {
        await assert.rejects(replayExtraction(cwd));
        assert.equal(replayResult(cwd).unassisted.confirmed.length, 1);
      }
    }
  }
  const again = await fresh('revise', { key: revised.key, request: 'Expand Billing history instead of Public records' });
  assert.equal(again.remaining.at(-1).sealedPanel, true);
  assert.equal((await fresh('exploreallow', { token: again.token })).status, 'complete');
});

test('section edit rejects an incorrect old section, unsafe names, extra instructions and forbidden targets locally', async t => {
  const { edit, net } = await savedPanel(t);
  for (const request of ['Expand Billing history instead', 'Change Archive to Public records',
    'Expand Public records instead of Other', 'Expand Public records or News instead',
    'Expand Public records then open Help instead', 'Activate Public records instead',
    'Expand payment instead', 'Expand Private records instead', 'Expand Billing account instead',
    'Expand Public records instead and stop when a form appears', 'Expand Public records instead\nClick Help']) {
    await assert.rejects(edit(request), e => e.field === 'change', request);
  }
  assert.deepEqual(net.lookups, []);
});

test('section edit stops on a changed route, wrong scope, missing proof or a request during expansion', async t => {
  const { net, app, allow, edit, original } = await savedPanel(t);
  for (const body of [nextPanel.replace('aria-labelledby="indexButton"', ''),
    nextPanel.replace('type="button"', 'type="submit"'), '<nav>' + nextPanel + '</nav>', nextPanel + nextPanel,
    nextPanel.replace('records.hidden=false', "records.hidden=false;location.href='/other'")]) {
    net.article = panelExample + body;
    const visit = await allow(await edit('Expand Public records instead'));
    assert.equal(visit.status, 'interrupted');
    assert.equal(visit.confirmed.length, 1);
    assert.equal(visit.approve, undefined);
    assert.deepEqual(net.requests.splice(0), ['/', '/article']);
  }
  net.article = panelExample.replace('Billing history', 'Public records');
  const relabelled = await allow(await edit('Expand Public records instead'));
  assert.equal(relabelled.status, 'interrupted');
  assert.equal(relabelled.confirmed.length, 1);
  assert.equal(relabelled.uncertain, false);
  assert.deepEqual(net.requests.splice(0), ['/', '/article']);
  net.body = '<a href="/other">Archive</a>';
  const changed = await allow(await edit('Expand Public records instead'));
  assert.equal(changed.status, 'interrupted');
  assert.deepEqual(net.requests, ['/']);
  assert.equal(app.handoff(original.key).steps.at(-1).control.name, 'Billing history');
});

test('section edit support preserves earlier choice edits and the unchanged panel digest', async t => {
  const { net, app, explore, allow } = setup(t);
  net.body = density(radio + wide) + panelExample;
  const first = await explore(choose + '\n' + panelRequest);
  assert.equal(first.status, 'complete', first.reason);
  const saved = await app('approve', { token: first.approve });
  const edit = () => app('revise', { key: saved.key, request: 'Instead of picking Compact pick Wide' });
  const page = net.body;
  net.body = page.replaceAll('toggle', 'newToggle');
  const changed = await allow(await edit());
  assert.equal(changed.status, 'interrupted');
  assert.equal(changed.uncertain, false);
  assert.equal(changed.confirmed.length, 1);
  net.body = page;
  const result = await allow(await edit());
  assert.equal(result.status, 'complete', result.reason);
  assert.deepEqual(result.confirmed.at(-1), first.confirmed.at(-1));
  const updated = await app('approve', { token: result.approve });
  assert.equal(updated.revision, 2);
});

test('section edit preserves quoted labels including a leading article', async t => {
  const { net, allow, edit } = await savedPanel(t);
  net.article = panelExample + nextPanel.replace('Public records', 'The Archive');
  const review = await edit('Instead of expanding Billing history, expand “The Archive”');
  assert.equal(review.remaining.at(-1).name, 'The Archive');
  const result = await allow(review);
  assert.equal(result.status, 'complete', result.reason);
  assert.equal(result.confirmed.at(-1).control.name, 'The Archive');
});

test('section edit stops before an earlier choice with changed heading evidence', async t => {
  const { net, app, explore, allow } = setup(t);
  net.body = density(radio + wide) + panelExample + nextPanel;
  const first = await explore(choose + '\n' + panelRequest);
  assert.equal(first.status, 'complete', first.reason);
  const saved = await app('approve', { token: first.approve });
  net.body = net.body.replaceAll('h2', 'h3');
  const result = await allow(await app('revise', { key: saved.key, request: 'Expand Public records instead' }));
  assert.equal(result.status, 'interrupted');
  assert.equal(result.reason, 'unrelated');
  assert.equal(result.uncertain, false);
  assert.deepEqual(result.confirmed, []);
});
