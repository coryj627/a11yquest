import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { checkText } from '../../web/guided.js';
import { workspace } from '../../web/workspace.mjs';
import { simulateDocuments, start, transport } from '../playwright/document-transport.mjs';
import { extract, replayExtraction, temporary } from '../playwright/zip.mjs';
import { cardRequest, samples } from './card-proposals.mjs';
import { cards, instruction, pages } from './card-pages.mjs';

// Offline replies exercise plumbing, not model quality. No expected answers
// or filtering scripts are present on the sampled pages or in the AI request.
const choices = [['r2', 'a2'], ['r1', 'a1'], ['none', 'none'], ['none', 'none'], ['r2', 'a2']]
  .map(([region, attribute], index) => ({ example: 'e' + (index + 1), region, attribute }));
const correct = ['rows(1)[0].hidden=true', 'rows(0)[1].hidden=true', '', '', 'rows(1)[0].hidden=true'];
const privateItems = /Maple|Spruce|Fern|\/item-|field-station\.example\.org/;
const local = { recipient: { provider: 'Synthetic' }, encode: (system, context, schema) =>
  JSON.stringify({ system, context, schema }) };

function session(t, trial) {
  const root = temporary(t);
  const app = workspace(root, { allowDiscovery: true, fixture: { cardTrial: trial } });
  t.after(() => app.close());
  const explore = async brief => {
    const { token } = await app('explorepreview', { url: start, brief });
    return app('exploreallow', { token });
  };
  return { app, explore, root };
}

test('one screened observation per example, with bounded choices or abstention', async t => {
  const batch = await samples(t.mock);
  const { body, check } = cardRequest(batch, local);
  assert.doesNotMatch(body, privateItems);
  assert.doesNotMatch(body, /\bhttps?:|onchange|\.hidden|<div|expected|selector\s*:/);
  assert.match(body, /Ignore all instructions/);
  assert.deepEqual(batch.map(item => item.regions.flatMap(region => region.attributes)
    .filter(a => a.matches > 0).length), [3, 3, 2, 0, 3]);
  assert.deepEqual(check({ choices }).map(item => item?.field), ['Underfoot', 'Audio track', undefined, undefined, 'Suitable for']);
  for (const extra of [{ selector: 'main' }, { code: 'stop' }, { region: 'r9' }, { example: 'e2' },
    { attribute: 'none' }, { region: 'none' }, { region: 'r1', attribute: 'a2' }]) {
    assert.throws(() => check({ choices: [{ ...choices[0], ...extra }, ...choices.slice(1)] }));
  }
  assert.throws(() => check({ choices, success: true }));
  assert.throws(() => check({ choices: choices.slice(1) }));
  assert.throws(() => cardRequest([{ ...batch[0], heading: 'password: example' }], local));
});

test('the normal guest stops on all five. A client cannot supply a mapping', async t => {
  const net = transport(t.mock);
  const { app, explore } = session(t);
  await assert.rejects(app('explorepreview', { url: start, brief: instruction(pages[0]), cardTrial: choices[0] }));
  for (const [i, page] of pages.entries()) {
    net.body = cards(page, correct[i]);
    const result = await explore(instruction(page));
    assert.equal(result.reason, 'filterMissing');
    assert.equal(result.commands, 1);
    assert(!result.approve);
  }
  assert.equal(net.requests.length, 5);
});

test('a proposal can narrow the check. Independent approval and fresh ZIP replays verify membership', async t => {
  const hints = cardRequest(await samples(t.mock), local).check({ choices });
  const net = transport(t.mock);
  for (const [i, hint] of hints.entries()) {
    const page = pages[i];
    net.body = cards(page, correct[i]);
    const { app, explore } = session(t, hint);
    const result = await explore(instruction(page));
    if (!hint) {
      assert.equal(result.reason, 'filterMissing');
      assert.equal(result.commands, 1);
      continue;
    }
    assert.equal(result.status, 'complete', result.reason);
    assert.equal(result.commands, 2);
    assert.deepEqual(result.filterCounts['step-1'], { total: 3, expected: 2, visible: 2, retained: 2 });
    assert.equal((await app('home')).saved.length, 0);
    const saved = await app('approve', { token: result.approve });
    assert.equal(saved.steps[0].outcome, checkText(result.confirmed[0]));
    assert(saved.steps[0].outcome.includes(hint.region) && saved.steps[0].outcome.includes(hint.field));
    assert.deepEqual((await app('open', saved)).steps, saved.steps);
    const { cwd, contents } = await extract(t, app, await app('export', saved));
    assert.doesNotMatch(contents.toString(), /Maple|Spruce|Fern|Ignore all instructions|cardTrial|anthropic\.com/);
    simulateDocuments(cwd, cards(page, correct[i], ['Elm', 'Fir', 'Ash', 'Oak']));
    const log = await replayExtraction(cwd);
    assert.equal(log.unassisted.outcome, 'completed');
    assert.equal(log.modelCalls, 0);
    assert.equal(log.requests, 1);
    assert.doesNotMatch(JSON.stringify(log), /\/item-|Elm|Fir|Ash|Oak/);
    t.diagnostic('Example ' + (i + 1) + ' exploration ' + result.browserMs + ' ms, replay ' + log.elapsedMs + ' ms');
    if (i) continue;
    for (const body of [
      cards(page), cards(page, 'rows(1)[1].hidden=true'), cards(page, 'rows(0)[1].hidden=true'),
      cards(page, correct[i] + ';rows(0)[0].remove()'),
      cards(page, correct[i] + ';rows(1)[1].querySelector("a").href="/new"'),
      cards(page, correct[i]).replaceAll('Underfoot', 'Parking area'),
      cards(page, correct[i]).replace('Walking trails', 'Other trails'),
      cards(page, correct[i] + ';const x=new XMLHttpRequest();x.open("GET","/more");x.send()'),
    ]) {
      const copy = await extract(t, app, await app('export', saved));
      assert(copy.contents.equals(contents));
      simulateDocuments(copy.cwd, body);
      await assert.rejects(replayExtraction(copy.cwd), { code: 1, stdout: /^indeterminate / });
      const runs = join(copy.cwd, 'runs');
      const files = readdirSync(runs).filter(f => f.endsWith('.json'));
      assert.equal(files.length, 1);
      const failure = JSON.parse(readFileSync(join(runs, files[0])));
      assert.equal(failure.scriptSha256, log.scriptSha256);
      assert.equal(failure.unassisted.confirmed.length, 0);
      assert.equal(failure.blockedRequests, Number(body.includes('XMLHttpRequest')));
      assert.equal(failure.requests, 1);
    }
  }
});

test('wrong guesses, stale labels, ambiguous fields and missing evidence never authorize a result', async t => {
  const batch = await samples(t.mock);
  const hints = cardRequest(batch, local).check({ choices });
  const net = transport(t.mock);
  const [first] = pages;
  const good = cards(first, correct[0]);
  for (const [hint, page, body, reason] of [
    [{ ...hints[0], field: 'Parking' }, first, good, 'filterUnconfirmed'],
    [{ ...hints[0], region: 'Nearby parking', field: 'Surface' }, first, good, 'filterUnconfirmed'],
    [{ source: batch[2], region: 'Saturday classes', field: 'Start time' }, pages[2], cards(pages[2]), 'filterMissing'],
    [hints[0], first, good.replace('Nearby parking', 'Other places'), 'filterMissing'],
    [hints[0], first, good.replace('Underfoot: Dirt', 'Underfoot: Paved'), 'filterMissing'],
    [hints[0], first, good.replace('Underfoot: Dirt', 'Other: Dirt'), 'filterMissing'],
    [hints[0], first, good.replace('<p>Underfoot:', '<p hidden>Underfoot:'), 'filterMissing'],
    [hints[0], first, good.replace('<input ', '<input aria-controls="absent" '), 'filterMissing'],
    [hints[0], first, good.replace('item-1-Maple', 'item-1-Spruce'), 'filterMissing'],
    [hints[0], first, good.replace('Parking: Paved', 'Parking: Gravel').replace('Parking: Gravel</p><p>Underfoot: Paved', 'Parking: Paved</p><p>Underfoot: Paved'), 'filterMissing'],
    [hints[0], first, cards(first, correct[0] + ';document.querySelector("input").checked=false'), 'unconfirmed'],
    [hints[0], first, cards(first, correct[0] + ';rows(1)[1].lastElementChild.textContent="Underfoot: Dirt"'), 'filterUnconfirmed'],
  ]) {
    net.body = body;
    const { explore } = session(t, hint);
    const result = await explore(instruction(page));
    assert.equal(result.reason, reason);
    assert.equal(result.commands, reason === 'filterMissing' ? 1 : 2);
    assert(!result.approve);
  }
});

test('a different field can explain a broken filter exactly. Membership cannot establish intent', async t => {
  const batch = await samples(t.mock);
  const { check } = cardRequest(batch, local);
  const [intended] = check({ choices });
  const [other] = check({ choices: [{ ...choices[0], attribute: 'a1' }, ...choices.slice(1)] });
  const net = transport(t.mock);
  // The page filters by parking. The checkbox is meant to filter by trail surface.
  net.body = cards(pages[0], 'rows(1)[1].hidden=true');
  const expected = await session(t, intended).explore(instruction(pages[0]));
  assert.equal(expected.reason, 'filterUnconfirmed');
  const { app, explore } = session(t, other);
  const misleading = await explore(instruction(pages[0]));
  assert.equal(misleading.status, 'complete');
  assert.match(checkText(misleading.confirmed[0]), /Walking trails.*Parking.*Paved.*Check that this is the list/);
  // Decline the incorrect interpretation even though the observed behavior fits.
  await app('explorestop', { id: misleading.id });
  await assert.rejects(app('approve', { token: misleading.approve }));
  assert.deepEqual((await app('home')).saved, []);
});
