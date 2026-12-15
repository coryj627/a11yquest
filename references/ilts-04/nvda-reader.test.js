import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createReader, limits, Interruption } from './nvda-reader.js';
import { openPitch, changeTopic, cancelPitch } from './nvda-route.js';

const journal = 'From the Storm Journal, heading, level 2';
const opener = 'Pitch a storm story, button';
const dialog = 'Pitch a storm story, dialog. First name, edit, blank';
const original = 'Topic, combo box, Story submission, collapsed';
const expanded = 'expanded. list. Story submission, 1 of 4';

function sequence(first, ...phrases) {
  const commands = [];
  const reader = createReader(first, (input, strategy, action) => {
    commands.push(action ? input + ' ' + action.name : input);
    assert.ok(phrases.length, 'Unexpected command');
    return phrases.shift();
  });
  return { commands, reader };
}

for (const topic of ['Media request', 'Product question']) {
  test(topic + ' requires focused readback before the exact Cancel', async () => {
    const moves = topic === 'Media request' ? ['Media request, not selected, 2 of 4'] :
      ['Media request, not selected, 2 of 4', 'Sponsorship, not selected, 3 of 4',
        'Product question, not selected, 4 of 4'];
    const { reader, commands } = sequence('Home, document', journal, opener, dialog,
      'Email, edit, blank', original, expanded, ...moves, 'collapsed',
      'Topic, combo box, ' + topic + ', focused, collapsed',
      'Message, edit', 'Submit pitch, button', 'Cancel, button', opener);
    await openPitch(reader);
    assert.deepEqual(await changeTopic(reader, topic), { before: 'Story submission', after: topic });
    await cancelPitch(reader);
    assert.deepEqual(commands, ['nextHeading', 'Tab', 'Enter Pitch a storm story', 'Tab', 'Tab',
      'Alt+ArrowDown Topic', ...moves.map(() => 'ArrowDown'), 'Enter ' + topic, 'reportCurrentFocus',
      'Tab', 'Tab', 'Tab', 'Enter Cancel']);
    await assert.rejects(reader.activate(), Interruption);
  });
}

test('unknown and already selected topics prevent opening the list', async () => {
  for (const phrase of ['Topic, combo box, collapsed', 'Topic, combo box, Media request, collapsed']) {
    const { reader, commands } = sequence(phrase);
    await assert.rejects(changeTopic(reader, 'Media request'), Interruption);
    assert.deepEqual(commands, []);
  }
});

test('a highlight or a stale focus report cannot authorize Cancel', async () => {
  for (const cue of ['', original, 'Media request, 2 of 4', 'Topic, combo box, Media request, expanded']) {
    const { reader, commands } = sequence(original, expanded, 'Media request, not selected, 2 of 4',
      'Topic, combo box, Media request, collapsed', cue);
    await assert.rejects(changeTopic(reader, 'Media request'), /committed change/);
    assert.equal(commands.at(-1), 'reportCurrentFocus');
    await assert.rejects(reader.commit(), Interruption);
  }
});

test('stop at a closed list, missing cue or the last option without wrapping', async () => {
  for (const list of [['collapsed'], [expanded, ''], [expanded, 'Other Media request, 4 of 4']]) {
    const { reader, commands } = sequence(original, ...list);
    await assert.rejects(changeTopic(reader, 'Media request'), Interruption);
    assert.equal(commands.length, list.length);
    assert.ok(!commands.some(c => c.startsWith('Enter')));
  }
});

test('check dialog context once and stop if only the original button is announced', async () => {
  const { reader, commands } = sequence(journal, opener, opener, opener);
  await assert.rejects(openPitch(reader), /named dialog/);
  assert.deepEqual(commands, ['Tab', 'Enter Pitch a storm story', 'reportCurrentFocus']);
});

test('repeated headings are allowed, with a finite search limit', async () => {
  const repeat = 'Storm stories, heading, level 3';
  const { reader } = sequence(repeat, repeat, journal, opener, dialog);
  await openPitch(reader);
  const bounded = sequence(repeat, ...Array(limits.heading).fill(repeat));
  await assert.rejects(openPitch(bounded.reader), /Search limit/);
  assert.equal(bounded.commands.length, limits.heading);
});

test('never accept a similar button or leave the dialog to find Cancel', async () => {
  const { reader, commands } = sequence('Cancel subscription, button', 'out of dialog. Cancel, button');
  await assert.rejects(cancelPitch(reader), /Left the search area/);
  assert.deepEqual(commands, ['Tab']);
});

test('allow region context before the exact button, stopping at the next heading', async () => {
  const { reader } = sequence(journal, 'Home, document. main landmark, Journal, region, ' + opener, dialog);
  await openPitch(reader);
  const other = sequence(journal, 'Journal, region, Other ' + opener, 'Article, heading, level 3');
  await assert.rejects(openPitch(other.reader), /Left the journal/);
  assert.deepEqual(other.commands, ['Tab', 'Tab']);
});

test('a silent load permits only one focus check before heading navigation', async () => {
  const ready = sequence('', 'Home, document, focused', journal, opener, dialog);
  await openPitch(ready.reader);
  assert.deepEqual(ready.commands, ['reportCurrentFocus', 'nextHeading', 'Tab', 'Enter Pitch a storm story']);
  const silent = sequence('', '');
  await assert.rejects(openPitch(silent.reader), /Missing NVDA cue/);
  assert.deepEqual(silent.commands, ['reportCurrentFocus']);
});
