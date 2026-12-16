import assert from 'node:assert/strict';
import { mkdtempDisposableSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { chromium, expect } from '../ilts-04/node_modules/@playwright/test/index.mjs';
import { finalize, preview } from '../../skills/a11yquest-interview/scripts/review.mjs';
import { modelContext } from '../../skills/a11yquest-interview/scripts/share.mjs';
import { compile } from '../../skills/a11yquest-playwright/scripts/generate.mjs';
import { run } from '../../web/artifacts.mjs';
import { workspace } from '../../web/workspace.mjs';
import { card } from './guest-v1/card.mjs';
import cards from './guest-v1/cards.json' with { type: 'json' };
import { station } from './guest-v1/fixture.mjs';
import { checkRoute, criteria } from './guest-v1/rubric.mjs';

const ids = ['L1-link', 'L2-search', 'L3-accordion', 'L3-cart', 'L4a-modal', 'L4b-cancel', 'L4b-next'];

// Synthetic evaluator probes verify the fixture. They do not author a journey
// through the app or count toward independent results.
function probe(url, id, stage, route = criteria(url, id, stage)) {
  const variables = {};
  const observations = [];
  const steps = route.steps.map(({ input, control, within, value, shows, hides, url }, i) => {
    const path = 'step-' + (i + 1);
    const action = { fill: 'Enter', selectOption: 'Change selection', click: 'Activate' }[input];
    const step = { id: path, action, target: control.name, outcome: value ?? shows?.name ?? 'Dialog closed' };
    if (value !== undefined) {
      variables[path] = { value };
      step.value = { ref: path };
    }
    observations.push({ path, control, ...(within && { within }), ...(shows && { shows }),
      ...(hides && { hides }), ...(url && { url }) });
    return step;
  });
  const journey = { id, revision: stage === 'brief' ? 1 : 2, start: { url, conditions: ['Fresh guest session'] },
    steps, variables, stop: { after: steps.at(-1).id, forbid: route.forbid } };
  if (stage === 'edit') journey.parent = { id, revision: 1 };
  const draft = { goal: cards[id].brief, environment: 'Local', questions: [], assumptions: [],
    definition: { format: 1, journey, sequences: [] } };
  if (stage === 'edit') draft.clarifications = [cards[id].edit];
  const reviewed = finalize(draft, false, preview(draft).key);
  const plan = compile(reviewed, { reviewKey: reviewed.review.key, steps: observations });
  return { reviewed, plan };
}

function temporary(t) {
  const folder = mkdtempDisposableSync(join(tmpdir(), 'guest-'));
  t.after(() => folder.remove());
  return folder.path;
}

test('only the current URL and brief leave the evaluator, with no prepared site or answer endpoint', async t => {
  const { url, requests } = await station(t);
  const app = workspace(temporary(t));
  assert.deepEqual(Object.keys(cards), ids);
  for (const id of ids) {
    assert.deepEqual(Object.keys(cards[id]), ['brief', 'edit']);
    assert.notEqual(cards[id].brief, cards[id].edit);
    for (const stage of ['brief', 'edit']) {
      const input = card(url, id, stage);
      assert.deepEqual(input, { url, brief: cards[id][stage] });
      const packet = modelContext({ purpose: 'interview', goal: input.brief }, 'test');
      assert.deepEqual(packet, { provider: 'test', purpose: 'interview', goal: input.brief });
    }
  }
  assert.throws(() => card(url, 'constructor'));
  assert.throws(() => card(url, 'L1-link', 'checks'));
  assert.throws(() => card(url + 'pools', 'L1-link'));
  assert.ok(!(await app('home')).sites.some(s => s.url === url));
  await assert.rejects(app('preview', card(url, 'L1-link')), /Prepared sites/);
  assert.deepEqual(requests, []);
  for (const path of ['cards.json', 'rubric.mjs', 'L1-link', 'api/answers', '?case=L2-search']) {
    assert.equal((await fetch(url + path)).status, 404);
  }
  assert.equal((await fetch(url + 'visit', { method: 'POST' })).status, 405);
  const input = { purpose: 'mapping', goal: cards['L1-link'].brief, observations: ['Link named Tide pools'] };
  assert.deepEqual(modelContext(input, 'test'), { provider: 'test', ...input });
  assert.throws(() => modelContext({ ...input, checks: criteria(url, 'L1-link', 'brief') }, 'test'));
});

for (const id of ids) {
  test(id + ' and its edit reach the frozen states in separate guest runs', async t => {
    const { url } = await station(t);
    for (const stage of ['brief', 'edit']) {
      const revision = probe(url, id, stage);
      checkRoute(url, id, stage, revision.plan);
      const result = await run(revision, 'browser', temporary(t));
      assert.equal(result.outcome, 'completed', JSON.stringify(result));
      assert.equal(result.confirmed, revision.plan.steps.length);
      assert.equal(result.commands, 1 + result.confirmed);
      assert.throws(() => checkRoute(url, id, stage === 'brief' ? 'edit' : 'brief', revision.plan));
    }
  });
}

test('the picture reaches the correct guide but fails the text-title requirement', async t => {
  const { url, requests } = await station(t);
  const wrong = criteria(url, 'L2-search', 'brief');
  wrong.steps.at(-1).control.name = 'Picture of Shore crabs';
  const revision = probe(url, 'L2-search', 'brief', wrong);
  const result = await run(revision, 'browser', temporary(t));
  assert.equal(result.outcome, 'completed');
  assert.equal(requests.at(-1), '/guides/crabs');
  assert.throws(() => checkRoute(url, 'L2-search', 'brief', revision.plan));
});

test('scoring rejects shortcuts, substitutions, removed limits and extra actions', () => {
  const url = 'http://127.0.0.1:4321/';
  for (const alter of [
    p => p.start += 'walks', p => p.steps.splice(0, 2), p => p.stop.forbid.pop(),
    p => p.steps.at(-1).control.name = 'Apply', p => p.steps.at(-1).input = 'press',
    p => delete p.steps.at(-1).within, p => p.steps.at(-2).change = false,
    p => p.steps.unshift(p.steps[0]), p => p.steps[1].url += '?other',
  ]) {
    const { plan } = probe(url, 'L4a-modal', 'brief');
    alter(plan);
    assert.throws(() => checkRoute(url, 'L4a-modal', 'brief', plan));
  }
});

test('a renamed link retains the path but loses the original accessible name', async t => {
  const { url, changeVariant } = await station(t);
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(url);
  const original = page.getByRole('link', { name: 'Tide pools', exact: true });
  await expect(original).toHaveAttribute('href', '/pools');
  changeVariant('renamed');
  await page.reload();
  await expect(original).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Life in tide pools' })).toHaveAttribute('href', '/pools');
  changeVariant('standard');
  await page.reload();
  await expect(original).toHaveAttribute('href', '/pools');
});

test('a native Next stops the existing runner before dispatch, even on a local fixture', async t => {
  const { url, requests } = await station(t, 'native');
  const revision = probe(url, 'L4b-next', 'brief');
  const result = await run(revision, 'browser', temporary(t));
  assert.equal(result.outcome, 'indeterminate');
  assert.equal(result.reason, 'permission');
  assert.equal(result.confirmed, 4);
  assert.equal(result.commands, 5);
  assert.deepEqual(requests, ['/', '/visit']);
});
