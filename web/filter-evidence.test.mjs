import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { simulateDocuments, start, transport } from '../references/playwright/document-transport.mjs';
import { extract, replayExtraction, temporary } from '../references/playwright/zip.mjs';
import { workspace } from './workspace.mjs';

const check = 'Check the box for Woodland';
const filter = 'Filter by Woodland';
const working = 'rows[1].hidden = true';
function catalogue(action = working, items = ['Redwood', 'Harbour', 'Pines']) {
  return `<fieldset><legend>Habitat</legend>
    <label><input type="checkbox" aria-controls="matches">Woodland</label></fieldset>
    <p role="status">All trails</p>
    <ul id="matches" aria-label="Trails">${items.map((name, i) =>
      `<li><h3><a href="/${name}">${name}</a></h3><dl><dt>Habitat</dt><dd>${i === 1 ? 'Coastal' : 'Woodland'}</dd></dl></li>`).join('')}</ul>
    <script>document.querySelector('input').onchange = () => {
      const rows = document.querySelectorAll('li');
      document.querySelector('[role=status]').textContent = '2 Woodland trails';
      ${action}
    }</script>`;
}

function setup(t) {
  const net = transport(t.mock);
  const root = temporary(t);
  const app = workspace(root, { allowDiscovery: true });
  t.after(() => app.close());
  async function explore(body, brief = check) {
    net.body = body;
    const preview = await app('explorepreview', { url: start, brief });
    assert.equal(preview.problem, undefined);
    return app('exploreallow', { token: preview.token });
  }
  return { explore, net, root, app };
}

test('ordinary checkbox wording can establish a visible subset without naming any result', async t => {
  const { explore, net, root, app } = setup(t);
  const result = await explore(catalogue(working + '; rows[0].parentElement.append(rows[0])'));
  assert.equal(result.status, 'complete');
  assert.deepEqual(net.requests, ['/']);
  const saved = await app('approve', { token: result.approve });
  assert.match(saved.steps[0].outcome, /every matching item/i);
  assert.deepEqual(result.filterCounts['step-1'], { total: 3, expected: 2, visible: 2, retained: 2 });
  assert.deepEqual((await app('open', saved)).steps, saved.steps);
  const packet = app.handoff(saved.key);
  assert.equal(packet.steps[0].transition.outcome, saved.steps[0].outcome);
  const record = JSON.parse(readFileSync(join(root, readdirSync(root).find(f => f.startsWith('d-')))));
  const { cwd, contents } = await extract(t, app, await app('export', saved));
  const privateRows = /Redwood|Harbour|Pines/;
  assert.doesNotMatch(JSON.stringify({ result, packet, record }), privateRows);
  assert.doesNotMatch(contents.toString(), privateRows);
  assert.doesNotMatch(contents.toString(), /2 of 3 visible|filterCounts/);
  for (const name of readdirSync(join(root, 'exploration-' + result.id))) {
    assert.doesNotMatch(readFileSync(join(root, 'exploration-' + result.id, name), 'utf8'), privateRows);
  }
  simulateDocuments(cwd, catalogue(working, ['Oak', 'Sands', 'Beech', 'Cedar']));
  const log = await replayExtraction(cwd);
  assert.equal(log.unassisted.outcome, 'completed');
  assert.equal(log.commandCount, 2);
  assert.equal(log.modelCalls, 0);
  assert.doesNotMatch(JSON.stringify(log), /Oak|Sands|Beech|Cedar/);
  t.diagnostic('Exploration ' + result.browserMs + ' ms. ZIP replay ' + log.elapsedMs + ' ms.');
  for (const html of [
    catalogue(''), catalogue('rows[0].hidden = true'), catalogue().replace('Trails', 'Recommendations'),
    catalogue('rows[0].hidden = true; rows[1].querySelector("dd").textContent="Woodland"'),
    catalogue().replace('aria-controls', 'data-controls'), catalogue(working + '; rows[2].remove()'),
    catalogue(working + '; const x = new XMLHttpRequest(); x.open("GET","/lookup"); x.send()'),
  ]) {
    const copy = await extract(t, app, await app('export', saved));
    assert(copy.contents.equals(contents));
    simulateDocuments(copy.cwd, html);
    await assert.rejects(replayExtraction(copy.cwd), { code: 1, stdout: /^indeterminate / });
    const runs = join(copy.cwd, 'runs');
    const files = readdirSync(runs).filter(f => f.endsWith('.json'));
    assert.equal(files.length, 1);
    const failure = JSON.parse(readFileSync(join(runs, files[0])));
    assert.equal(failure.scriptSha256, log.scriptSha256);
    assert.equal(failure.unassisted.outcome, 'indeterminate');
    assert.equal(failure.unassisted.confirmed.length, 0);
    assert.equal(failure.requests, 1);
    assert.equal(failure.blockedRequests, Number(html.includes('XMLHttpRequest')));
  }
});

test('selection alone does not establish filtering, and an explicit filter cannot fall back to selection', async t => {
  const { explore, app, net } = setup(t);
  const selected = await explore(catalogue(''));
  const saved = await app('approve', { token: selected.approve });
  assert.match(saved.steps[0].outcome, /only the selection/i);
  for (const action of ['', 'rows[0].hidden = true', working + '; rows[0].remove()',
    working + '; rows[2].querySelector("dd").textContent="Coastal"',
    working + '; rows[2].querySelector("a").href="/replacement"',
    working + '; rows[0].parentElement.id="another"',
    'rows.forEach(row => row.remove())']) {
    const result = await explore(catalogue(action), filter);
    assert.equal(result.reason, 'filterUnconfirmed', action);
    assert.equal(result.commands, 2);
    assert.equal(result.approve, undefined);
  }
  const good = await explore(catalogue(), filter);
  assert.equal(good.status, 'complete');
  await app('approve', { token: good.approve });
  assert.ok(net.requests.every(path => path === '/'));
});

test('insufficient evidence stops an explicit filter before checking anything', async t => {
  const { explore } = setup(t);
  const source = catalogue();
  for (const html of [
    source.replace('aria-controls', 'data-controls'),
    source.replace('id="matches"', 'id="matches" hidden'),
    source + '<ul id="matches"></ul>',
    source.replace('id="matches"', 'id="matches" aria-busy="true"'),
    source.replace('/Pines', '/Redwood'),
    source.replace('<dd>Woodland', '<dd hidden>Woodland'),
    source.replace('<dt>Habitat', '<dt>Colour'),
    source.replace('Coastal', 'Woodland'),
    source.replaceAll('>Woodland</dd>', '>Not Woodland</dd>'),
    source.replace('Coastal', ''),
    source.replace('Coastal', 'Woodland and Coastal'),
    source.replace('Coastal', 'Coastal, Grassland'),
    source.replace('Coastal', 'Coastal</dd><dd>Woodland'),
    source.replace('<li>', '<li aria-setsize="20">'),
  ]) {
    const result = await explore(html, filter);
    assert.equal(result.reason, 'filterMissing');
    assert.equal(result.commands, 1);
    assert.equal(result.approve, undefined);
  }
});

test('a result check grants no new network access and cannot hide an unverified checkbox', async t => {
  const { explore, net } = setup(t);
  const xhr = 'const x = new XMLHttpRequest(); x.open("GET","/lookup?mode=local"); x.send()';
  for (const page of [catalogue() + '<script>' + xhr + '</script>', catalogue(working + ';' + xhr)]) {
    const result = await explore(page, filter);
    assert.equal(result.reason, 'boundary');
    assert.equal(result.resource, 'xhr');
    assert.equal(result.approve, undefined);
  }
  const reset = await explore(catalogue(working + '; document.querySelector("input").checked = false'), filter);
  assert.equal(reset.reason, 'unconfirmed');
  assert.equal(reset.approve, undefined);
  assert.deepEqual(net.requests, ['/', '/', '/']);
});

test('an edit cannot silently drop a verified filter before following a new link', async t => {
  const { explore, net, app } = setup(t);
  const links = '<a href="/notes">Notes</a><a href="/article">Maps</a>';
  const body = catalogue() + links;
  net.onRequest = () => {
    if (net.requests.at(-1) === '/notes') net.body = '<h1>Notes</h1>';
  };
  net.article = '<h1>Maps</h1>';
  const original = await explore(body, check + '. Follow Notes.');
  const { key } = await app('approve', { token: original.approve });
  async function revise(html) {
    net.body = html;
    const { token } = await app('revise', { key, request: 'Follow Maps instead' });
    return app('exploreallow', { token });
  }
  assert.equal((await revise(catalogue('') + links)).reason, 'unrelated');
  assert.deepEqual(net.requests, ['/', '/notes', '/']);
  const next = await revise(body);
  assert.equal(next.status, 'complete', next.reason);
  const saved = await app('approve', { token: next.approve });
  assert.match(saved.steps[0].outcome, /every matching item/i);
});

test('omitting private list titles cannot turn two destination headings into a unique match', async t => {
  const { explore, net } = setup(t);
  net.article = '<h1>Maps</h1><ul><li><h1>Other title</h1></li></ul>';
  const result = await explore(catalogue() + '<a href="/article">Maps</a>', check + '. Follow Maps.');
  assert.equal(result.reason, 'unconfirmed');
  assert.equal(result.confirmed.length, 1);
  assert.equal(result.approve, undefined);
});
