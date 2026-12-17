// Evaluator only. Never load trial inputs or scores from the authoring path.
import assert from 'node:assert/strict';
import { hash } from 'node:crypto';

// Compare the exact reviewed packets and single-use dispatch receipts before
// scoring. Ignore only the two places where the provider identifies the model.
function evidence({ body, meta, started, finished, sent }, model) {
  assert.equal(hash('sha256', body), meta.sha);
  assert.equal(sent, meta.sha);
  assert.equal(meta.endpoint, 'https://api.anthropic.com/v1/messages');
  assert.equal(meta.model, model);
  assert.equal(meta.effort, 'medium');
  assert.match(meta.observation, /^[0-9a-f]{64}$/);
  assert.equal(started.model, model);
  assert.equal(started.effort, meta.effort);
  assert.deepEqual(started.limits, meta.limits);
  const { timeoutMs, inputLimit, outputLimit } = started.limits;
  assert.ok(started.id && started.id === finished.id && started.call === finished.call);
  assert.equal(finished.actualModel, model);
  assert.equal(finished.failure, null);
  for (const [n, ceiling] of [[finished.elapsedMs, timeoutMs], [finished.usage.input, inputLimit],
    [finished.usage.output, outputLimit]]) {
    assert.ok(Number.isSafeInteger(n) && n >= 0 && n <= ceiling);
  }
  const packet = JSON.parse(body);
  assert.equal(packet.model, model);
  assert.equal(packet.max_tokens, outputLimit);
  assert.equal(packet.output_config.effort, 'medium');
  assert.equal(packet.messages.length, 1);
  assert.equal(packet.messages[0].role, 'user');
  assert.equal(packet.tools, undefined);
  const context = JSON.parse(packet.messages[0].content);
  assert.equal(context.provider, 'Anthropic Messages ' + model);
  assert.equal(context.purpose, 'mapping');
  delete packet.model;
  delete context.provider;
  packet.messages[0].content = context;
  return { packet, timeoutMs, inputLimit, observation: meta.observation, id: meta.id, stage: meta.stage };
}

export function checkPair(baseline, comparison) {
  assert.notEqual(baseline.started.id, comparison.started.id);
  assert.deepEqual(evidence(baseline, 'claude-sonnet-4-6'), evidence(comparison, 'claude-sonnet-5-5'));
}
