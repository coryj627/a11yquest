import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempDisposableSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { finalize, preview, verify } from '../../skills/a11yquest-interview/scripts/review.mjs';

const skill = new URL('../../skills/a11yquest-interview/', import.meta.url);
const example = readFileSync(new URL('references/review.md', skill), 'utf8').split('```json')[1].split('```')[0];
const search = () => JSON.parse(example);
function pitch() {
  return {
    mode: 'guided',
    environment: 'Public site',
    tasks: ['Open the story pitch form.', 'Change Topic to Media request.', 'Choose Cancel.'],
    constraints: ['No submission.'],
    clarifications: ['Use Cancel even if Close also dismisses the dialog.'],
    assumptions: [], questions: [],
    definition: JSON.parse(readFileSync(new URL('../ilts-04/pitch.json', import.meta.url))),
  };
}

test('the goal example shows exact starting conditions, method, value and stop before approval', () => {
  const draft = search();
  const review = preview(draft);
  assert.equal(review.policy, 'full');
  assert.equal(review.required, true);
  assert.match(review.summary, /https:\/\/shop\.example\/[\s\S]*Fresh guest session/);
  assert.match(review.summary, /1\. Enter “blue mugs” in the header search field[\s\S]*2\. Activate the Search button/);
  assert.match(review.summary, /Allowed methods\s+- Use the Search button/);
  assert.match(review.summary, /Never do the following\n- Press Enter\n- Open a product/);
  assert.match(review.summary, /Stop at this result\s+The results for blue mugs appear/);
  assert.throws(() => finalize(draft), /explicit acceptance/);
  const saved = finalize(draft, false, review.key);
  verify(saved);
  assert.equal(saved.review.decision, 'accepted');
  assert.equal(saved.executionAuthorized, false);
});

test('guided, numbered steps expand the actual pinned ILTS-04 sequence before Cancel', () => {
  const draft = pitch();
  const { summary, key } = preview(draft);
  assert.match(summary, /1\. Activate Pitch a storm story[\s\S]*2\. Change the selection in Topic[\s\S]*“Media request”[\s\S]*3\. Activate Cancel/);
  assert.match(summary, /Submit a pitch/);
  assert.throws(() => finalize(draft, false, 'confirmed one step'));
  const saved = finalize(draft, false, key);
  assert.deepEqual(saved.draft, draft);
  assert.equal(saved.executionAuthorized, false);
});

test('review policy is independent of guidance and always withholds execution', () => {
  for (const draft of [pitch(), search()]) {
    const automatic = finalize(draft, true);
    verify(automatic);
    assert.equal(automatic.review.decision, 'not-required');
    assert.equal(automatic.executionAuthorized, false);
    assert.throws(() => finalize(draft, true, preview(draft).key));
    draft.assumptions.push('I will stop on the results page, leaving the first product unopened.');
    const short = preview(draft, true);
    assert.ok(short.required);
    assert.ok(short.summary.includes(draft.assumptions[0]));
    assert.doesNotMatch(short.summary, /1\. /);
    assert.throws(() => finalize(draft, true), /explicit acceptance/);
    assert.throws(() => finalize(draft, true, preview(draft).key), /explicit acceptance/);
    const accepted = finalize(draft, true, short.key);
    verify(accepted);
    assert.equal(accepted.executionAuthorized, false);
  }
});

test('ambiguity blocks both paths including a consequential action with a prior approval', () => {
  const draft = search();
  draft.definition.journey.steps.at(-1).target = 'Place order';
  const saved = finalize(draft, false, preview(draft).key);
  assert.equal(saved.executionAuthorized, false);
  draft.questions.push('Which of the two stores should receive the order?');
  for (const policy of [true, false]) {
    assert.throws(() => finalize(draft, policy, saved.review.key), /outstanding questions/);
  }
});

test('an equivalent text clue and a screened image description produce the same route', () => {
  const draft = search();
  const original = preview(draft);
  draft.clues[0].source = 'image';
  assert.equal(preview(draft).summary, original.summary);
  assert.notEqual(preview(draft).key, original.key);
  draft.clues[0].raw = 'example.png';
  assert.throws(() => preview(draft));
  delete draft.clues;
  assert.equal(preview(draft).summary, original.summary);
});

test('private data stays a reference and the checker never resolves it', () => {
  const draft = pitch();
  draft.definition.journey.variables.topic = { external: 'PRIVATE_TOPIC' };
  const { summary } = preview(draft);
  assert.match(summary, /private value “PRIVATE_TOPIC”/);
  draft.definition.journey.variables.topic.value = 'unexpected literal';
  assert.throws(() => preview(draft));
});

test('the exact scope, source, decision and permission boundary survive serialization', () => {
  const draft = pitch();
  const { key } = preview(draft);
  const record = finalize(draft, false, key);
  for (const change of [
    d => d.definition.journey.variables.topic.value = 'Product question',
    d => d.definition.journey.revision++,
    d => d.definition.journey.start.url = 'https://different.example/',
    d => d.definition.journey.steps.at(-1).target = 'Close',
    d => d.definition.journey.stop.forbid.pop(),
    d => d.definition.sequences[0].steps[0].methods = ['Use the menu'],
    d => d.clarifications.push('Another answer'), d => d.tasks.reverse(),
    d => d.environment = 'Production', d => d.assumptions.push('End early.'),
  ]) {
    const edited = structuredClone(draft);
    change(edited);
    assert.throws(() => finalize(edited, false, key), /explicit acceptance/);
    assert.throws(() => verify({ ...record, draft: edited }));
  }
  for (const change of [
    r => r.executionAuthorized = true, r => r.review.policy = 'material-only',
    r => r.review.decision = 'not-required', r => r.draft.review = 'accepted',
    r => r.draft.definition.journey.executionAuthorized = true,
  ]) {
    const edited = structuredClone(record);
    change(edited);
    assert.throws(() => verify(edited));
  }
  verify(JSON.parse(JSON.stringify(record)));
});

test('reject incomplete or misleading inputs even with shorter review enabled', () => {
  for (const change of [
    d => delete d.goal, d => d.mode = 'guided-and-approved', d => d.questions = null,
    d => delete d.assumptions, d => d.environment = ' ', d => d.goal = 'Goal\nFake review',
    d => d.definition.journey.start.url = 'file:///tmp/local',
    d => d.definition.journey.start.url = 'https://user:secret@example.org',
    d => d.definition.journey.start.conditions = [],
    d => d.definition.journey.steps[0].value = { value: 'inline' },
    d => d.definition.journey.steps[0].methods = [],
    d => d.definition.journey.steps[0].id = 'search',
    d => d.definition.journey.stop.after = 'type',
    d => d.definition.journey.steps[0].outcome = '',
  ]) {
    const draft = search();
    change(draft);
    assert.throws(() => finalize(draft, true));
  }
});

test('nested pins keep their own inputs, repeated calls and final expanded stop', () => {
  const draft = pitch();
  const { journey, sequences } = draft.definition;
  const call = journey.steps[0];
  sequences.push({ id: 'outer', revision: 1, inputs: ['item'], steps: [
    { ...call, with: { choice: { ref: 'item' } } },
  ] });
  journey.variables.second = { value: 'Product question' };
  journey.steps.push({ id: 'again', use: { id: 'outer', revision: 1 }, with: { item: { ref: 'second' } } });
  journey.stop.after = 'again';
  const { summary } = preview(draft);
  assert.match(summary, /2\..*“Media request”[\s\S]*5\..*“Product question”/);
  assert.match(summary, /Stop at this result\s+The selected topic has changed/);
});

test('broken pins, cycles, invalid bindings and extra definitions cannot reach review', () => {
  for (const change of [
    (j, s) => s.pop(), (j, s) => s.push(s[0]), (j, s) => s.push({ ...s[0], revision: 2 }),
    j => j.steps[0].use.revision = 'latest', j => j.steps[0].use.revision++,
    j => j.steps[0].with = {}, j => j.steps[0].with.extra = { ref: 'topic' },
    (j, s) => s[0].steps[1].value.ref = 'topic',
    (j, s) => s[0].steps.push({ ...j.steps[0], with: { choice: { ref: 'choice' } } }),
  ]) {
    const draft = pitch();
    change(draft.definition.journey, draft.definition.sequences);
    assert.throws(() => preview(draft));
  }
});

function workspace(t) {
  const dir = mkdtempDisposableSync(join(tmpdir(), 'interview-'));
  t.after(() => dir.remove());
  const cli = fileURLToPath(new URL('scripts/review.mjs', skill));
  const run = (...args) => spawnSync(process.execPath, [cli, ...args], { cwd: dir.path, encoding: 'utf8' });
  return { dir, run };
}

test('CLI keeps the key out of the review, protects prior files and handles private errors', t => {
  const { dir, run } = workspace(t);
  const input = join(dir.path, 'draft.json');
  const output = join(dir.path, 'reviewed.json');
  writeFileSync(input, example);
  const { status, stdout, stderr } = run(input);
  assert.equal(status, 0);
  assert.match(stderr.trim(), /^[a-f0-9]{64}$/);
  assert.ok(!stdout.includes(stderr.trim()));
  assert.equal(run(input, '--save', output).status, 1);
  const save = () => run(input, '--save', output, '--accept', stderr.trim());
  assert.equal(save().status, 0);
  if (process.platform !== 'win32') assert.equal(statSync(output).mode & 0o077, 0);
  assert.match(save().stderr, /unchanged/);
  assert.equal(run('--verify', output).status, 0);
  assert.equal(run('--verify', output, '--material-only').status, 1);
  writeFileSync(input, 'PRIVATE-CANARY');
  const bad = run(input);
  assert.equal(bad.status, 1);
  assert.doesNotMatch(bad.stderr, /PRIVATE-CANARY/);
});

test('the shorter CLI path saves only the explicit policy and rechecks a correction', t => {
  const { dir, run } = workspace(t);
  const draft = pitch();
  const write = () => writeFileSync(join(dir.path, 'draft.json'), JSON.stringify(draft));
  const short = (...args) => run('draft.json', '--material-only', ...args);
  write();
  assert.equal(short().stderr, '');
  assert.equal(short('--save', 'original.json').status, 0);
  draft.definition.journey.parent = { id: 'pitch', revision: 1 };
  draft.definition.journey.revision = 2;
  draft.clarifications.push('Use Product question instead.');
  draft.definition.journey.variables.topic.value = 'Product question';
  draft.assumptions.push('Use Cancel again, leaving the pitch unsent.');
  write();
  const key = short().stderr.trim();
  assert.equal(short('--save', 'revision.json').status, 1);
  assert.equal(short('--save', 'revision.json', '--accept', key).status, 0);
  for (const [file, topic] of [['original.json', 'Media request'], ['revision.json', 'Product question']]) {
    assert.equal(run('--verify', file).status, 0);
    const result = JSON.parse(readFileSync(join(dir.path, file)));
    assert.equal(result.draft.definition.journey.variables.topic.value, topic);
    assert.equal(result.executionAuthorized, false);
  }
});
