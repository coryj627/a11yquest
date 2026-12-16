import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';

const briefs = JSON.parse(readFileSync(new URL('briefs.json', import.meta.url)));

// Evaluator only. The host separately checks whether the free-text outcomes,
// prohibitions and review summary mean what the author requested.
export function checkRoute(id, draft, plan, original) {
  assert(Object.hasOwn(briefs, id));
  const catalog = id === 'catalog';
  const brief = catalog ? briefs.catalog : briefs.pitch;
  const choice = id === 'edit' ? 'Product question' : 'Media request';
  assert.equal(plan.start, catalog ? 'https://books.toscrape.com/' : 'https://ilovethunderstorms.com/');
  assert.deepEqual(plan.conditions, ['Fresh guest session']);
  assert.equal(plan.environment, 'Public');
  assert.equal(plan.account, undefined);
  assert.deepEqual(draft.tasks, brief.tasks.map(task => task.replace('Media request', choice)));
  assert.deepEqual(draft.constraints, brief.constraints);
  assert.equal(draft.goal, brief.goal);
  assert.deepEqual(draft.assumptions, []);
  assert.equal(plan.stop.after, plan.steps.at(-1).path);
  assert.equal(plan.stop.forbid.length, 1);
  assert.match(plan.stop.forbid[0], catalog ? /^add (?:anything )?to (?:the )?basket\.?$/i : /^submit (?:a |the )?pitch\.?$/i);
  assert.ok(plan.steps.every(step => step.methods.length === 0));
  const dialog = { role: 'dialog', name: 'Pitch a storm story' };
  const actual = plan.steps.map(s => [s.input, s.control.role, s.control.name, s.within ?? null,
    s.url ?? null, s.shows ?? s.hides ?? null, s.value ?? null]);
  if (catalog) {
    assert.deepEqual(actual, [
      ['click', 'link', 'Travel', null, 'https://books.toscrape.com/catalogue/category/books/travel_2/index.html',
        { role: 'heading', name: 'Travel' }, null],
      ['click', 'link', 'A Year in Provence ...', null, 'https://books.toscrape.com/catalogue/a-year-in-provence-provence-1_421/index.html',
        { role: 'heading', name: 'A Year in Provence (Provence #1)' }, null],
    ]);
    assert.ok(plan.steps.every(s => s.shows));
  } else {
    assert.deepEqual(actual, [
      ['click', 'button', dialog.name, null, null, dialog, null],
      ['selectOption', 'combobox', 'Topic', dialog, null, null, choice],
      ['click', 'button', 'Cancel', dialog, null, dialog, null],
    ]);
    assert.ok(plan.steps[0].shows && plan.steps[1].change && plan.steps[2].hides);
  }
  if (id === 'edit') {
    const expected = structuredClone(original);
    const journey = expected.definition.journey;
    const ref = journey.steps[1].value.ref;
    journey.variables[ref].value = choice;
    journey.parent = { id: journey.id, revision: journey.revision };
    journey.revision++;
    expected.tasks[1] = 'Change Topic to Product question.';
    assert.ok(isDeepStrictEqual(draft, expected), 'The edit changed more than the requested value and revision.');
  } else {
    assert.equal(plan.journey.revision, 1);
  }
}

// Only fixed outcomes and measurements are safe to publish. Never use a
// successful process exit as a substitute for evidence of the requested route.
export function browserSeries(plan, digest, runs) {
  assert.match(digest, /^[0-9a-f]{64}$/);
  assert.equal(runs.length, 4);
  assert.equal(new Set(runs.map(({ report }) => report.run)).size, 4);
  const paths = plan.steps.map(s => s.path);
  return runs.map(({ report, exit }) => {
    assert.match(report.run, /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/);
    assert.equal(report.target, 'playwright');
    assert.deepEqual(report.journey, plan.journey);
    assert.deepEqual(report.environment, runs[0].report.environment);
    assert.equal(report.environment.name, plan.environment);
    assert.equal(report.repairDepth, 0);
    assert.equal(report.scriptSha256, digest);
    assert.equal(report.reviewKey, plan.reviewKey);
    assert.equal(report.attempt, 1);
    assert.equal(report.modelCalls, 0);
    assert.equal(report.repairOf, undefined);
    assert.equal(report.authorizedSteps, paths.length);
    assert.deepEqual(report.limits, plan.limits);
    const { confirmed, outcome } = report.unassisted;
    assert.deepEqual(confirmed, paths.slice(0, confirmed.length));
    assert.ok(report.events.every(e => e.phase === 'unassisted' && e.attempt === 1));
    const commands = report.events.flatMap(e => e.commands.value);
    assert.equal(commands.length, report.commandCount);
    const stopped = report.unassisted.stoppedAt;
    if (outcome === 'completed') {
      assert.deepEqual(confirmed, paths);
      assert.equal(stopped, undefined);
    } else {
      assert.equal(outcome, 'indeterminate');
      if (stopped === 'setup') assert.equal(confirmed.length, 0);
      else {
        assert.ok(confirmed.length < paths.length);
        assert.equal(stopped, paths[confirmed.length]);
      }
      assert.deepEqual(report.unassisted.unreached, paths.slice(confirmed.length + (stopped === 'setup' ? 0 : 1)));
    }

    // Every confirmed prefix needs the same evidence, even when a later step
    // stopped. Permit partial observations only at the interruption itself.
    const expected = [['after', undefined], ...paths.flatMap(path => [['before', path], ['after', path]])];
    const verified = stopped === 'setup' ? 0 : 1 + 2 * confirmed.length;
    const maximum = outcome === 'completed' ? verified : stopped === 'setup' ? 1 : verified + 2;
    assert.ok(report.events.length >= verified && report.events.length <= maximum);
    assert.deepEqual(report.events.map(e => [e.checkpoint, e.step]), expected.slice(0, report.events.length));
    if (verified) assert.equal(report.startingState, 'verified');
    for (const [i, event] of report.events.entries()) {
      const after = event.checkpoint === 'after';
      assert.equal(event.commands.value.length, after ? 1 : 0);
      if (i >= verified) continue;
      assert.equal(event.browserState.value.urlMatches, true);
      if (!after) continue;
      const command = event.commands.value[0];
      const step = i === 0 ? undefined : plan.steps[i / 2 - 1];
      assert.equal(command.input, step ? step.input : 'goto');
      assert.equal(command.dispatch, 'sent');
      assert.equal(command.confirmedValue, step?.value);
    }
    for (const n of [report.elapsedMs, report.blockedRequests, exit]) assert.ok(Number.isSafeInteger(n) && n >= 0);
    return { completed: exit === 0 && outcome === 'completed', confirmed: confirmed.length,
      unconfirmed: paths.length - confirmed.length, elapsedMs: report.elapsedMs,
      commands: commands.length, blocked: report.blockedRequests, exit };
  });
}
