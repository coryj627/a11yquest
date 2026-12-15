import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createReader, Interruption, limits } from './voiceover-reader.js';
import { openPitch, changeTopic, cancelPitch } from './voiceover-route.js';

const popup = (value, state = 'collapsed') => `${value} Topic Topic menu pop up ${state} button`;
const original = popup('Story submission');
const expanded = popup('Story submission', 'expanded');
const journal = 'From the Storm Journal heading level 2';
const opener = 'Pitch a storm story button';
const dialog = ['', 'Pitch a storm story dialog with 7 items First name edit text'];

function sequence(initial, ...frames) {
  const commands = [];
  function read(frame) {
    assert.notEqual(frame, undefined, 'Unexpected extra command');
    const [item, phrase] = Array.isArray(frame) ? frame : [frame, frame];
    return { item, phrase };
  }
  const reader = createReader(read(initial), (input, strategy, target) => {
    commands.push(target ?? input);
    return read(frames.shift());
  });
  return { reader, commands };
}

for (const topic of ['Media request', 'Product question']) {
  test(topic + ' requires a fresh readback, then the exact Cancel action', async () => {
    const { reader, commands } = sequence('Home web content', journal, opener, dialog,
      ['', 'Email edit text'], original, [expanded, 'Story submission selected menu item'],
      [expanded, 'Sponsorship'], [expanded, topic], [expanded, ''], popup(topic),
      ['', 'Message edit text'], 'Submit pitch button', 'Cancel button', opener);
    await openPitch(reader);
    assert.deepEqual(await changeTopic(reader, topic), { before: 'Story submission', after: topic });
    await cancelPitch(reader);
    assert.deepEqual(commands, ['nextHeading', 'next', 'Pitch a storm story', 'Tab', 'Tab',
      'Topic', 'ArrowDown', 'ArrowDown', topic, 'describeItem', 'next', 'next', 'next', 'Cancel']);
    await assert.rejects(reader.activate(), Interruption);
  });
}

test('dialog entry needs a named dialog, even after one context check', async () => {
  const { reader, commands } = sequence(journal, opener, opener, 'First name edit text');
  await assert.rejects(openPitch(reader), /No named dialog/);
  assert.deepEqual(commands, ['next', 'Pitch a storm story', 'describeItem']);
});

test('unknown or already selected starting values prevent activation', async () => {
  for (const initial of ['Topic menu pop up collapsed button', popup('Media request')]) {
    const { reader, commands } = sequence(initial);
    await assert.rejects(changeTopic(reader, 'Media request'), Interruption);
    assert.deepEqual(commands, []);
  }
});

test('a highlight is insufficient when the menu closes early or readback is stale', async () => {
  for (const result of [expanded, original, '']) {
    const { reader, commands } = sequence(original, [expanded, 'Story submission'],
      [expanded, 'Media request'], [expanded, 'Media request'], result);
    await assert.rejects(changeTopic(reader, 'Media request'), /committed change/);
    assert.equal(commands.at(-1), 'describeItem');
  }
  const { reader, commands } = sequence(original, [original, 'Media request']);
  await assert.rejects(changeTopic(reader, 'Media request'), /open Topic/);
  assert.deepEqual(commands, ['Topic']);
});

test('stop at the next section and bound the search for Cancel', async () => {
  const { reader } = sequence(journal, 'Another heading level 2');
  await assert.rejects(openPitch(reader), /Left the journal/);
  const { reader: other, commands } = sequence('Cancel subscription button',
    ...Array.from({ length: limits.button }, (_, index) => 'Other item ' + index));
  await assert.rejects(cancelPitch(other), /Search limit/);
  assert.equal(commands.length, limits.button);
  assert.ok(commands.every(input => input === 'next'));
});

test('distinct headings with the same cue do not imply a loop', async () => {
  const repeat = 'Stories heading level 2';
  const { reader } = sequence(repeat, repeat, journal, opener, dialog);
  await openPitch(reader);
});

test('an option with a similar name and the menu boundary cannot authorize selection', async () => {
  const { reader, commands } = sequence(original, [expanded, 'Story submission'],
    [expanded, 'Media request details'], [expanded, 'End of menu']);
  await assert.rejects(changeTopic(reader, 'Media request'), /Left the search area/);
  assert.deepEqual(commands, ['Topic', 'ArrowDown', 'ArrowDown']);
});

test('a missing highlight stops without sending a second activation', async () => {
  const { reader, commands } = sequence(original, [expanded, '']);
  await assert.rejects(changeTopic(reader, 'Media request'), /No menu highlight/);
  assert.deepEqual(commands, ['Topic']);
});
