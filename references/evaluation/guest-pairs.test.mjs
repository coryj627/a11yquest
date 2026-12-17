import assert from 'node:assert/strict';
import { hash, randomUUID } from 'node:crypto';
import test from 'node:test';
import { checkPair } from './guest-pairs.mjs';

function arm(model, change = () => {}) {
  const context = { provider: 'Anthropic Messages ' + model, purpose: 'mapping',
    tasks: ['Open the article'], observations: ['Article link'] };
  const request = { model, system: 'Choose a control', max_tokens: 1024, output_config: { effort: 'medium' } };
  change(request, context);
  request.messages = [{ role: 'user', content: JSON.stringify(context) }];
  const body = JSON.stringify(request);
  const sent = hash('sha256', body);
  const limits = { timeoutMs: 30000, inputLimit: 16384, outputLimit: 1024 };
  const meta = { id: 'link', stage: 'brief', model, effort: 'medium', limits, sha: sent,
    endpoint: 'https://api.anthropic.com/v1/messages', observation: 'a'.repeat(64) };
  const started = { id: randomUUID(), call: 1, model, effort: 'medium', limits };
  const finished = { id: started.id, call: 1, actualModel: model, failure: null,
    elapsedMs: 905, usage: { input: 620, output: 22 } };
  return { body, sent, meta, started, finished };
}

const baseline = arm('claude-sonnet-4-6');
const comparison = change => arm('claude-sonnet-5-5', change);

test('compare frozen requests with different model labels and independent response times', () => {
  const second = comparison();
  second.finished.elapsedMs++;
  checkPair(baseline, second);
});

test('even separately reviewed packets cannot be paired across changed instructions, actions or observations', () => {
  for (const change of [
    r => r.system += ' Choose the second link', r => r.output_config.effort = 'high',
    r => r.tools = [], (_, c) => c.tasks.push('Continue'),
    (_, c) => c.tasks[0] += ' claude-sonnet-5-5', (_, c) => c.observations[0] = 'Picture',
  ]) assert.throws(() => checkPair(baseline, comparison(change)));
});

test('exclude changed evidence, mismatched dispatches, unavailable arms and duplicate receipts', () => {
  for (const change of [
    b => b.meta.observation = 'b'.repeat(64), b => b.meta.stage = 'edit',
    b => b.sent = baseline.sent, b => b.body += ' ', b => b.finished.call++,
    b => b.finished.failure = 'unavailable', b => b.finished.actualModel = baseline.meta.model,
    b => b.finished.usage = null, b => b.finished.elapsedMs = 30001,
    b => b.started.id = b.finished.id = baseline.started.id,
  ]) {
    const second = comparison();
    change(second);
    assert.throws(() => checkPair(baseline, second));
  }
});
