import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { isDeepStrictEqual, parseArgs } from 'node:util';
import { fields, lines, route, text } from './route.mjs';
import { screen } from './share.mjs';

export function projectAlias(name) {
  assert(/^[a-z][a-z0-9-]{0,30}$/.test(text(name)), 'Use a short lowercase, non-private alias.');
  return name;
}

function checkBrief(draft) {
  fields(draft, ['mode', 'project', 'environment', 'account', 'goal', 'tasks', 'constraints', 'clues',
    'clarifications', 'questions', 'assumptions', 'definition']);
  if ('mode' in draft) assert(['guided', 'autonomous'].includes(draft.mode), 'Choose guided or autonomous authoring.');
  text(draft.environment);
  if ('account' in draft) assert('project' in draft, 'Choose the project for the designated test account.');
  if ('project' in draft) {
    for (const field of ['project', 'environment', 'account']) {
      if (field in draft) projectAlias(draft[field]);
    }
  }
  if ('goal' in draft) text(draft.goal);
  if ('tasks' in draft) assert(lines(draft.tasks).length, 'Include the requested steps.');
  assert(draft.goal || draft.tasks, 'Describe the goal or give numbered steps.');
  for (const name of ['constraints', 'clarifications']) if (name in draft) lines(draft[name]);
  if ('clues' in draft) {
    assert(Array.isArray(draft.clues), 'Supply text for each clue.');
    for (const clue of draft.clues) {
      fields(clue, ['source', 'text']);
      assert(['image', 'description', 'observation'].includes(clue.source), 'Identify the source of each clue.');
      text(clue.text);
    }
  }
  assert(!lines(draft.questions).length, 'Resolve outstanding questions with the author before review.');
  lines(draft.assumptions);
}

export function checkStartingState(draft) {
  const conditions = draft.definition.journey.start.conditions.map(c => c.toLowerCase());
  const required = draft.account ? ['fresh test account session'] : ['fresh guest session', 'guest, signed out'];
  assert(conditions.some(c => required.includes(c)) &&
    conditions.every(c => required.includes(c) || c === 'fresh browser session'),
    'Unsupported or conflicting starting state.');
}

export function preview(draft, materialOnly = false) {
  assert(typeof materialOnly === 'boolean', 'Choose a review policy.');
  screen(draft);
  checkBrief(draft);
  const actions = route(draft.definition);
  const { start, stop } = draft.definition.journey;
  const { assumptions } = draft;
  const policy = materialOnly ? 'material-only' : 'full';
  const key = createHash('sha256').update(JSON.stringify({ draft, policy })).digest('hex');
  const required = !materialOnly || assumptions.length > 0;
  const summary = [];
  if (draft.project) {
    checkStartingState(draft);
    summary.push('Project ' + draft.project + ', environment ' + draft.environment + '.',
      draft.account ? 'Start signed in with test account ' + draft.account + ' in a fresh session.' :
        'Start as a guest in a fresh session.');
  }
  if (!materialOnly) {
    summary.push('Your journey');
    if (draft.goal) summary.push(draft.goal);
    summary.push('Start at ' + start.url + ' (' + draft.environment + ').', ...start.conditions, '');
    for (const [i, { instruction, outcome, methods }] of actions.entries()) {
      summary.push((i + 1) + '. ' + instruction);
      if (methods.length) summary.push('   Allowed methods', ...methods.map(m => '   - ' + m));
      if (i + 1 < actions.length) summary.push('   ' + outcome);
      else summary.push('   Stop at this result', '   ' + outcome);
    }
    if (draft.constraints?.length) summary.push('', 'Your instructions', ...draft.constraints.map(c => '- ' + c));
    if (stop.forbid.length) summary.push('', 'Never do the following', ...stop.forbid.map(f => '- ' + f));
  }
  if (assumptions.length) summary.push('', 'Assumptions to check', ...assumptions.map(s => '- ' + s));
  else summary.push('', 'No material assumptions.');
  if (materialOnly) summary.push('', 'Where to stop', actions.at(-1).outcome);
  summary.push('', 'This is a plan only. Reviewing it gives no permission to act.');
  if (required) summary.push(materialOnly
    ? 'Do you accept these assumptions, want changes or want to stop?'
    : 'Do you approve this plan, want changes or want to stop?');
  return { key, policy, required, summary: summary.join('\n').trim() };
}

// The host supplies the decision only after the author responds to this exact
// preview. A key guards against stale acceptance. It is not authentication.
export function finalize(draft, materialOnly, acceptedKey) {
  const { policy, key, required } = preview(draft, materialOnly);
  if (required) assert(acceptedKey === key, 'Show the current review and wait for explicit acceptance.');
  else assert(acceptedKey === undefined, 'No acceptance is needed for this review.');
  return {
    draft,
    review: { policy, key, decision: required ? 'accepted' : 'not-required' },
    executionAuthorized: false,
  };
}

export function verify(record) {
  fields(record, ['draft', 'review', 'executionAuthorized']);
  const { draft, review } = record;
  fields(review, ['policy', 'key', 'decision']);
  const expected = finalize(draft, review.policy === 'material-only',
    review.decision === 'accepted' ? review.key : undefined);
  assert(isDeepStrictEqual(record, expected), 'The handoff changed. Review the current draft before using it.');
}

function main() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      'material-only': { type: 'boolean' }, accept: { type: 'string' },
      save: { type: 'string' }, verify: { type: 'boolean' },
    },
  });
  assert(positionals.length === 1, 'Supply one private draft or handoff file.');
  const data = JSON.parse(readFileSync(positionals[0], 'utf8'));
  if (values.verify) {
    assert(Object.keys(values).length === 1, 'Verify the saved decision without overrides.');
    verify(data);
    console.log('Verified the reviewed intent. No execution permission was granted.');
  } else if (values.save !== undefined) {
    const result = finalize(data, values['material-only'], values.accept);
    writeFileSync(values.save, JSON.stringify(result, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
    console.log('Saved the intent. No execution permission was granted.');
  } else {
    assert(values.accept === undefined, 'Preview without an acceptance key.');
    const result = preview(data, values['material-only']);
    console.log(result.summary);
    if (result.required) console.error(result.key);
  }
}

if (import.meta.main) {
  try {
    main();
  } catch (error) {
    // JSON parser and file errors can contain private input or paths.
    console.error(error instanceof assert.AssertionError ? error.message :
      error.code === 'EEXIST' ? 'Choose a new file. The prior decision is unchanged.' :
      'Check the command, private file and JSON format.');
    process.exitCode = 1;
  }
}
