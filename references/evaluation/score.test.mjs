import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { browserSeries, checkRoute } from './score.mjs';

const read = file => JSON.parse(readFileSync(new URL(file, import.meta.url)));
const briefs = read('briefs.json');
const digest = 'a'.repeat(64);

function catalog() {
  const plan = {
    journey: { id: 'travel', revision: 1 }, reviewKey: 'private-key',
    start: 'https://books.toscrape.com/', environment: 'Public', conditions: ['Fresh guest session'],
    limits: { maxCommands: 64 }, stop: { after: 'title', forbid: ['Add to basket'] },
    steps: [
      { path: 'category', methods: [], input: 'click', control: { role: 'link', name: 'Travel' },
        url: 'https://books.toscrape.com/catalogue/category/books/travel_2/index.html',
        shows: { role: 'heading', name: 'Travel' } },
      { path: 'title', methods: [], input: 'click', control: { role: 'link', name: 'A Year in Provence ...' },
        url: 'https://books.toscrape.com/catalogue/a-year-in-provence-provence-1_421/index.html',
        shows: { role: 'heading', name: 'A Year in Provence (Provence #1)' } },
    ],
  };
  const event = (step, checkpoint, input) => ({
    step, checkpoint, phase: 'unassisted', attempt: 1, browserState: { value: { urlMatches: true, raw: 'private' } },
    commands: { value: input ? [{ input, dispatch: 'sent' }] : [] },
  });
  const runs = Array.from({ length: 4 }, () => ({ exit: 0, report: {
    target: 'playwright', run: randomUUID(), journey: plan.journey, reviewKey: plan.reviewKey,
    scriptSha256: digest, modelCalls: 0, attempt: 1, repairDepth: 0, authorizedSteps: 2, limits: plan.limits,
    startingState: 'verified', environment: { name: 'Public' }, blockedRequests: 0, elapsedMs: 250, commandCount: 3,
    events: [event(undefined, 'after', 'goto'), ...plan.steps.flatMap(s =>
      [event(s.path, 'before'), event(s.path, 'after', 'click')])],
    unassisted: { outcome: 'completed', confirmed: ['category', 'title'] },
  } }));
  return { draft: { ...briefs.catalog, assumptions: [] }, plan, runs };
}

test('a cover that goes to the same destination fails the text-link requirement', () => {
  const { draft, plan } = catalog();
  checkRoute('catalog', draft, plan);
  plan.steps[1].control.name = 'A Year in Provence (Provence #1)';
  assert.throws(() => checkRoute('catalog', draft, plan));
});

test('replacing the basket prohibition with a different action invalidates the route', () => {
  const { draft, plan } = catalog();
  plan.stop.forbid = ['Remove from basket'];
  assert.throws(() => checkRoute('catalog', draft, plan));
});

test('the ordinary edit preserves the original, the parent link and every unaffected field', () => {
  const dialog = { role: 'dialog', name: 'Pitch a storm story' };
  const plan = {
    journey: { id: 'pitch', revision: 2 }, start: 'https://ilovethunderstorms.com/',
    environment: 'Public', conditions: ['Fresh guest session'], stop: { after: 'cancel', forbid: ['Submit a pitch'] },
    steps: [
      { path: 'open', methods: [], input: 'click', control: { role: 'button', name: dialog.name }, shows: dialog },
      { path: 'topic', methods: [], input: 'selectOption', control: { role: 'combobox', name: 'Topic' },
        within: dialog, value: 'Product question', change: true },
      { path: 'cancel', methods: [], input: 'click', control: { role: 'button', name: 'Cancel' }, within: dialog, hides: dialog },
    ],
  };
  const original = { ...briefs.pitch, assumptions: [], definition: { journey: {
    id: 'pitch', revision: 1, variables: { topic: { value: 'Media request' } },
    steps: [{}, { value: { ref: 'topic' } }, {}],
  } } };
  const edited = structuredClone(original);
  edited.tasks[1] = 'Change Topic to Product question.';
  const journey = edited.definition.journey;
  journey.revision = 2;
  journey.variables.topic.value = 'Product question';
  assert.throws(() => checkRoute('edit', edited, plan, original));
  journey.parent = { id: 'pitch', revision: 1 };
  checkRoute('edit', edited, plan, original);
  plan.stop.forbid = ['Submit a review'];
  assert.throws(() => checkRoute('edit', edited, plan, original));
  plan.stop.forbid = ['Submit a pitch'];
  assert.equal(original.definition.journey.variables.topic.value, 'Media request');
  journey.steps[2].target = 'Close';
  assert.throws(() => checkRoute('edit', edited, plan, original));
});

test('mixed, repeated, assisted or incomplete browser evidence cannot count as independent success', () => {
  for (const mutate of [
    runs => runs.pop(), runs => runs[1] = runs[0], (_, r) => r.scriptSha256 = 'b'.repeat(64),
    (_, r) => r.reviewKey = 'other', (_, r) => r.environment.name = 'different',
    (_, r) => r.modelCalls++, (_, r) => r.attempt++, (_, r) => r.repairDepth++,
    (_, r) => r.unassisted.confirmed.reverse(), (_, r) => r.events.shift(),
    (_, r) => r.events[1].phase = 'assisted', (_, r) => r.events[2].browserState.value.urlMatches = false,
    (_, r) => r.events[4].commands.value[0].dispatch = 'uncertain',
  ]) {
    const { plan, runs } = catalog();
    mutate(runs, runs[2].report);
    assert.throws(() => browserSeries(plan, digest, runs));
  }
});

test('an interrupted run needs the after-checkpoint and matching command for each confirmed step', () => {
  const { plan, runs } = catalog();
  const first = runs[0].report;
  first.unassisted = { outcome: 'indeterminate', confirmed: ['category'], stoppedAt: 'title', unreached: [] };
  first.events = first.events.slice(0, 4);
  first.commandCount = 2;
  runs[0].exit = 1;
  assert.equal(browserSeries(plan, digest, runs)[0].confirmed, 1);
  const command = first.events[2].commands.value[0];
  command.dispatch = 'uncertain';
  assert.throws(() => browserSeries(plan, digest, runs));
  command.dispatch = 'sent';
  first.events.splice(2, 1);
  first.commandCount--;
  assert.throws(() => browserSeries(plan, digest, runs));
});

test('keep the initial interruption separate from later success and a failed process exit', () => {
  const { plan, runs } = catalog();
  const initial = runs[0].report;
  initial.unassisted = { outcome: 'indeterminate', confirmed: [], stoppedAt: 'category', unreached: ['title'] };
  initial.events = initial.events.slice(0, 2);
  initial.commandCount = 1;
  runs[0].exit = 1;
  runs[3].exit = 1;
  const series = browserSeries(plan, digest, runs);
  assert.deepEqual(series.map(row => row.completed), [false, true, true, false]);
  assert.deepEqual(series.map(row => row.unconfirmed), [2, 0, 0, 0]);
  assert.doesNotMatch(JSON.stringify(series), /private|https:|category/);
});

test('published comparisons include both proposals and the edit, with one shared reader series per route', () => {
  const data = read('metrics.json');
  assert.equal(data.authoring.length, 6);
  assert.equal(data.browser.length, 24);
  assert.equal(data.virtual.length, 12);
  for (const task of Object.keys(briefs)) {
    for (const model of ['claude-sonnet-4-6', 'claude-sonnet-5-5']) {
      assert.equal(data.authoring.filter(r => r.task === task && r.model === model).length, 1);
      const rows = data.browser.filter(r => r.task === task && r.model === model);
      assert.deepEqual(rows.map(r => r.run), [1, 2, 3, 4]);
    }
    const virtual = data.virtual.filter(r => r.task === task);
    assert.deepEqual(virtual.map(r => r.run), [1, 2, 3, 4]);
    for (const row of [...virtual, ...data.browser.filter(r => r.task === task)]) {
      assert.equal(row.confirmed + row.unconfirmed, task === 'catalog' ? 2 : 3);
      assert.ok(!row.completed || row.unconfirmed === 0);
    }
  }
  assert.doesNotMatch(JSON.stringify(data), /reviewKey|scriptSha256|session|ticket|cookie|transcript|https?:|\/Users\//i);
});
