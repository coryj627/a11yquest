import assert from 'node:assert/strict';
import { hash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { preview } from '../skills/a11yquest-interview/scripts/review.mjs';
import { compile, compileGuest } from '../skills/a11yquest-playwright/scripts/generate.mjs';
import { definitionFor } from './author.mjs';
import { actionText, checkText, decisionText } from './guided.js';
import { proposal, repeatedResult, requirements, resolve } from './intent.mjs';
import { confirmedStep } from './interaction.mjs';

// Read only receipts from the completed visit. Never accept a path, a mapping
// or a proposed check from the client. Rebuild against the screened observations
// so a well-formed definition alone cannot substitute a different interaction.
export function discovered(root, source, fixtureURL) {
  const { type, version, visit, files, limits } = source;
  assert(type === 'discovered' && version === 1 && /^[a-f0-9-]{36}$/.test(visit));
  const dir = join(root, 'exploration-' + visit);
  const used = new Set();
  function receipt(name) {
    const bytes = readFileSync(join(dir, name + '.json'));
    assert.equal(hash('sha256', bytes), files[name]);
    const item = JSON.parse(bytes);
    assert.equal(item.id, visit);
    used.add(name);
    return item;
  }
  const start = receipt('started');
  const { url, environment, route } = start;
  assert(environment === 'Public' || (environment === 'Local' && url === fixtureURL &&
    /^http:\/\/127\.0\.0\.1:\d+\/$/.test(url)));
  assert.deepEqual(start.limits, limits);
  const { tasks, actions, forbid } = route;
  assert.deepEqual(route, JSON.parse(JSON.stringify(requirements(tasks.join('\n')))));
  assert(!route.problem);
  const finish = receipt('finished');
  assert(finish.status === 'complete' && !finish.uncertain && finish.url === url && finish.environment === environment);
  assert.deepEqual(finish.tasks, tasks);
  assert.deepEqual(finish.forbid, forbid);
  assert.equal(finish.stop, route.stop);
  let evidence = receipt('initial').observation;
  assert.equal(evidence.browserState.value.url, url);
  const confirmed = [], answers = [], checks = [];
  const permissions = new Set([start.permission]);
  let parent;
  for (const intent of actions) {
    const { path, line, wording } = intent;
    const previous = confirmed.at(-1);
    const answer = finish.answers[answers.length];
    if (answer?.path === path) {
      const saved = receipt(path + '-answer');
      assert.deepEqual(saved.answer, answer);
      if (answer.repeated) {
        const result = repeatedResult(intent, previous, evidence);
        assert(result);
        assert.deepEqual(repeatedResult(intent, previous, saved.observation), result);
        assert.deepEqual(answer, { path, line, wording, step: previous, repeated: true });
        answers.push(answer);
        evidence = saved.observation;
        continue;
      }
      assert.deepEqual(resolve(intent, saved.observation, route, environment, previous),
        resolve(intent, evidence, route, environment, previous));
      evidence = saved.observation;
    }
    const before = receipt(path + '-before');
    assert(before.permission && !permissions.has(before.permission));
    permissions.add(before.permission);
    const decision = resolve(intent, before.observation, route, environment, previous);
    assert.deepEqual(decision, resolve(intent, evidence, route, environment, previous));
    const index = decision.options.findIndex((_, i) => isDeepStrictEqual(proposal(intent, decision, i), before.step));
    assert(index >= 0);
    if (answer?.path === path) {
      assert.deepEqual(answer, { path, line, wording, step: before.step });
      answers.push(answer);
    } else assert.equal(decision.options.length, 1);
    for (const phase of ['dispatch', 'sent']) {
      const mark = receipt(path + '-' + phase);
      assert(mark.permission === before.permission && mark.path === path);
    }
    const after = receipt(path + '-after');
    assert(after.permission === before.permission && after.phase === 'sent' && !after.reason);
    assert.deepEqual(after.step, before.step);
    const step = confirmedStep(before.observation, after.observation, before.step, intent, parent);
    if (step.check === 'dialog') parent = before.observation.browserState.value;
    const check = { check: step.check };
    if (step.presentation) check.presentation = step.presentation;
    if (step.check === 'closure') check.parentHeading = parent.headings.find(h => h.level === 1).name;
    if (step.check === 'value') check.initial = decision.options[index].value;
    checks.push(check);
    confirmed.push(step);
    evidence = after.observation;
  }
  assert.equal(permissions.size, finish.commands);
  assert.deepEqual(answers, finish.answers);
  assert.deepEqual(confirmed, finish.confirmed);
  assert.deepEqual(finish.candidate, { start: url, environment, conditions: ['Fresh guest session'],
    steps: confirmed, stop: { after: confirmed.at(-1).path, forbid } });
  assert.equal(used.size, Object.keys(files).length);
  assert.deepEqual(readdirSync(dir).sort(), [...used].map(name => name + '.json').sort());

  const selected = confirmed.map(step => ({ ...step, id: step.path, outcome: checkText(step),
    action: { click: 'Activate', selectOption: 'Change selection', fill: 'Enter' }[step.input] }));
  // Bind the interview key to the original receipts as well as the brief.
  // Separate short groups so decimal runs cannot resemble private numbers.
  const discoveredId = 'd-' + hash('sha256', JSON.stringify(source)).slice(0, 32).match(/.{8}/g).join('x');
  const { definition, observations } = definitionFor(selected, { url, conditions: finish.candidate.conditions },
    forbid, { discoveredId });
  const draft = { environment, tasks, assumptions: [], questions: [], definition,
    constraints: confirmed.map(step => actionText(step) + (step.url ? ' — ' + step.url : '')) };
  if (answers.length) draft.clarifications = answers.map(decisionText);
  return { source, draft, observations, checks, name: new URL(url).hostname, key: preview(draft).key };
}

export function compileDiscovered({ key, source, observations, checks }, reviewed) {
  const { commands, repeats, browserMs } = source.limits;
  const limits = { maxCommands: commands, maxRepeats: repeats, timeoutMs: browserMs, maxRepairs: 0 };
  const mapping = { reviewKey: key, steps: observations };
  const plan = reviewed.draft.environment === 'Public'
    ? compileGuest(reviewed, mapping, limits) : compile(reviewed, mapping, undefined, limits);
  assert.equal(plan.steps.length, checks.length);
  return { ...plan, discovered: 1, steps: plan.steps.map((step, i) => ({ ...step, ...checks[i] })) };
}
