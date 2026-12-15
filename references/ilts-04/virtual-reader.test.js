import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
import { startReader, Interruption, identify } from './virtual-reader.js';
import { openPitch, changeTopic, cancelPitch } from './virtual-route.js';

test('recognition requires both the role and the reader item', () => {
  assert.equal(identify({ item: 'Cancel', phrase: 'button, Cancel, available' }, 'button', 'Cancel'), true);
  assert.equal(identify({ item: 'Cancel', phrase: 'heading, Cancel' }, 'button', 'Cancel'), false);
  assert.equal(identify({ item: 'Topic', phrase: 'combobox, Topic' }, 'combobox', 'Topic'), false);
  assert.equal(identify({ item: 'Cancel order', phrase: 'button, Cancel order' }, 'button', 'Cancel'), false);
});

test('Guidepup and Chromium on an isolated native select', async t => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent(`
    <main><h1>Example</h1>
    <h2>News</h2><h2>News</h2><h2>From the Storm Journal</h2>
    <button onclick="document.querySelector('dialog').showModal()">Pitch a storm story</button>
    <dialog aria-modal="true" aria-label="Pitch a storm story">
      <label>First name<input autofocus></label>
      <label>Topic<select><option>Story submission</option><option>Media request</option>
        <option>Product question</option></select></label>
      <button onclick="window.submitted = true">Submit pitch</button>
      <button type="button" onclick="document.querySelector('dialog').close()">Cancel</button>
    </dialog></main>`);
  const record = { environment: {}, sources: {}, topic: 'Media request', events: [] };
  const reader = await startReader(page, (_step, label, command, reading) => {
    record.events.push({ label, command, readerOutput: reading.output });
  }, record);
  await openPitch(reader);
  const headings = record.events.filter(e => e.command === 'moveToNextHeading');
  assert.equal(headings.filter(e => e.readerOutput.value.some(s => s.includes('News'))).length, 2);
  const result = await changeTopic(reader, record.topic);
  const combo = page.getByRole('combobox');
  assert.equal(result.before, 'Story submission');
  assert.equal(result.after, await combo.inputValue());
  t.diagnostic(`After Guidepup act on the option: ${result.after}`);
  // Compare first-letter navigation through the two keyboard implementations.
  await combo.selectOption({ label: 'Story submission' });
  await reader.press('m');
  t.diagnostic(`After virtual.press: ${await combo.inputValue()}`);
  await page.keyboard.press('m');
  assert.equal(await combo.inputValue(), 'Media request');
  // Changing Cancel into a submit control must veto the virtual click.
  const cancel = page.getByRole('button', { name: 'Cancel', exact: true });
  await cancel.evaluate(el => { el.type = 'submit'; });
  await assert.rejects(cancelPitch(reader), /No matching activation/);
  assert.equal(await page.getByRole('dialog').count(), 1);
  await cancel.evaluate(el => { el.type = 'button'; });
  await cancelPitch(reader);
  assert.equal(await page.getByRole('dialog').count(), 0);
  assert.equal(await page.evaluate(() => Boolean(window.submitted)), false);
  await reader.close();
});

test('an already selected target stops without activating or skipping the change', async () => {
  await assert.rejects(changeTopic({
    find: () => 'Product question',
    stop(reason) { throw new Interruption(reason); },
  }, 'Product question'), Interruption);
});

test('a missing heading stops at the movement limit without activation', async t => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent('<h1>Example</h1><h2>News</h2><button>Pitch a storm story</button>');
  const record = { environment: {}, sources: {}, events: [] };
  const reader = await startReader(page, (_step, _label, input) => record.events.push(input), record);
  await assert.rejects(openPitch(reader), Interruption);
  assert.equal(record.events.filter(input => input === 'moveToNextHeading').length, record.searchLimit);
  assert.ok(!record.events.includes('act'));
  await reader.close();
});
