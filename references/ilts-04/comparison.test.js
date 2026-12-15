import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compare } from './comparison.js';

function replay(run) {
  const events = ['homepage', 'entry', 'dialog', 'selection', 'cancellation', 'final']
    .map((checkpoint, i) => ({
      checkpoint, ordinal: i + 1, phase: 'unassisted', captureMs: run, elapsedMs: i * run,
      step: i < 3 ? 'prepare/open' : i === 3 ? 'prepare/choose' : 'cancel',
      browserState: { state: 'observed', value: {
        title: 'Home', url: 'https://example.org/', aria: [{ role: 'main' }],
        controls: [{ role: 'option', name: 'Media request', selected: i === 3 }],
      } },
      domFocus: { state: 'observed', value: { tag: 'body' } },
      commands: { state: 'observed', value: [] },
      readerPosition: { state: 'notApplicable', reason: 'Browser only' },
      readerOutput: { state: 'notApplicable', reason: 'Browser only' },
    }));
  return {
    format: 1, series: 'example', scriptSha256: 'fixture', target: 'playwright', journey: { id: 'pitch', revision: 1 },
    environment: { browser: 'chromium' }, sources: {}, run, attempt: 1, journeyStatus: 'passed', events,
  };
}

test('timing differences contribute to cost but do not change the observed state', () => {
  assert.deepEqual(compare([replay(1), replay(2)]), [
    { run: 1, captureMs: 6, differences: [] },
    { run: 2, captureMs: 12, differences: [] },
  ]);
});

test('each replay compares to the first and names changes without exposing values', () => {
  const second = replay(2);
  second.events[0].browserState.value.aria.push({ role: 'text', text: 'Changing weather' });
  second.events[2].domFocus.value = { tag: 'input' };
  second.events[3].browserState.value.controls[0].selected = false;
  const [, changed, same] = compare([replay(1), second, replay(3)]);
  assert.deepEqual(changed.differences, [
    { checkpoint: 'homepage', changed: ['aria'] },
    { checkpoint: 'dialog', changed: ['domFocus'] },
    { checkpoint: 'selection', changed: ['controls'] },
  ]);
  assert.deepEqual(same.differences, []);
});

test('incomplete or mismatched replays cannot be reported as equal', () => {
  for (const change of [
    r => r.events.pop(),
    r => r.events.reverse(),
    r => { r.journey.revision++; },
    r => { r.attempt++; },
    r => { r.series = 'other'; },
    r => { r.scriptSha256 = 'repaired'; },
    r => { r.journeyStatus = 'failed'; },
    r => { r.events[1].domFocus = { state: 'missing', reason: 'Unavailable' }; },
    r => { r.events[2].readerPosition = r.events[2].domFocus; },
    r => { delete r.events[3].browserState.value.controls; },
  ]) {
    const second = replay(2);
    change(second);
    assert.throws(() => compare([replay(1), second]), String(change));
  }
});
