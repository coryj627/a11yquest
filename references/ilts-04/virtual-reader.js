import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { expect } from '@playwright/test';

const require = createRequire(import.meta.url);
const bundle = require.resolve('@guidepup/virtual-screen-reader/browser.js');
const { version } = require('@guidepup/virtual-screen-reader/package.json');
const pitch = 'Pitch a storm story';
const limit = 24;

export class Interruption extends Error {}

// Guidepup exposes item text and phrases, not a structured current role.
// Match the role token and item separately, without prescribing a whole utterance.
export function identify({ item, phrase }, role, name) {
  if (phrase.split(', ')[0] !== role) return false;
  if (role === 'combobox') return item.startsWith(name + ', ') && item.slice(name.length + 2);
  return item === name;
}

export async function startReader(page, checkpoint, record) {
  record.environment.guidepup = version;
  record.searchLimit = limit;
  Object.assign(record.sources, {
    commands: 'Guidepup and Playwright', readerPosition: 'virtual.itemText',
    readerOutput: 'virtual.spokenPhraseLog',
  });

  // Import the locked browser bundle without a CDN or a global on the target page.
  const url = 'data:text/javascript;base64,' + await readFile(bundle, 'base64');
  const virtual = await page.evaluateHandle(async src => (await import(src)).virtual, url);
  let offset = 0;
  let current;
  let found;
  let dialogStart;
  const dialog = page.getByRole('dialog', { name: pitch, exact: true });
  const topic = dialog.getByRole('combobox', { name: 'Topic', exact: true });

  function stop(reason) {
    throw new Interruption(reason);
  }

  async function sample(label, command, dispatch, actor = 'Guidepup') {
    const reading = {
      phase: record.continuation ? 'assisted' : 'unassisted', actor, dispatch,
      strategy: actor === 'Playwright' ? 'selection assistance' : command ?? 'observe',
    };
    try {
      const state = await virtual.evaluate(async (v, start) => ({
        item: await v.itemText(), phrase: await v.lastSpokenPhrase(),
        phrases: (await v.spokenPhraseLog()).slice(start),
      }), offset);
      current = state;
      offset += state.phrases.length;
      reading.position = { state: 'observed', value: state.item };
      reading.output = { state: 'observed', value: state.phrases };
    } catch (error) {
      reading.position = reading.output = { state: 'missing', reason: 'Guidepup unavailable' };
      await checkpoint(record.step, label, command, reading);
      throw error;
    }
    await checkpoint(record.step, label, command, reading);
  }

  async function issue(label, input, send, actor) {
    let dispatch = 'failed';
    try {
      await send();
      dispatch = 'sent';
    } finally {
      await sample(label, input, dispatch, actor);
    }
  }

  await issue('homepage', 'start', () => virtual.evaluate(v => v.start({ container: document.body })));

  const press = key => issue('keyboard', 'press ' + key,
    () => virtual.evaluate((v, k) => v.press(k), key));

  async function find(role, name, direction = 'next') {
    const move = role === 'heading' ? 'moveToNextHeading' : direction;
    const seen = new Set();
    for (let i = 0; i <= limit; i++) {
      const match = identify(current, role, name);
      if (match) {
        found = { role, name, item: current.item };
        return match;
      }
      if (seen.has(current.phrase) || i === limit) stop(`Search exhausted for ${role} ${name}`);
      if (/^end of (dialog|document|region)\b/.test(current.phrase)
          || (role === 'option' && current.phrase.startsWith('end of combobox'))) {
        stop('Left the search area');
      }
      if (role === 'button' && name === pitch && i && current.phrase.startsWith('heading,')) {
        stop('Left the journal heading');
      }
      // Repeated structural phrases such as "paragraph" are not unique locations.
      if (current.item) seen.add(current.phrase);
      if (role === 'button' && name === 'Cancel') {
        await press('Tab');
        continue;
      }
      await issue('navigate', move, () => virtual.evaluate((v, action) =>
        action === 'moveToNextHeading' ? v.perform(v.commands.moveToNextHeading) : v[action](), move));
    }
  }

  async function activate() {
    const { role, name, item } = found;
    found = undefined;
    // Browser checks can veto an action. Only reader cues can initiate one.
    let target;
    let label;
    if (role === 'button' && name === pitch) {
      target = page.getByRole('button', { name, exact: true });
      label = 'dialog';
      await sample('entry');
      dialogStart = record.events.length;
    } else if (role === 'combobox' && name === 'Topic') {
      target = topic;
      const before = item.slice(name.length + 2);
      await expect(topic.getByRole('option', { name: before, exact: true, selected: true })).toHaveCount(1);
      label = 'list';
    } else if (role === 'option' && name === record.topic) {
      target = topic.getByRole('option', { name, exact: true, selected: false });
      label = 'selection';
    } else if (role === 'button' && name === 'Cancel') {
      target = dialog.getByRole('button', { name, exact: true });
      await expect(topic.getByRole('option', {
        name: record.topic, exact: true, selected: true,
      })).toHaveCount(1);
      label = 'cancellation';
    } else {
      stop('Unexpected activation request');
    }
    await expect(target).toHaveCount(1);
    const element = await target.elementHandle();
    await issue(label, 'act', () => virtual.evaluate(async (v, { element, item, role, opening }) => {
      if (await v.itemText() !== item) throw new Error('Reader position changed');
      // A late focus change must never redirect an activation to Submit.
      let allowed = false;
      function guard(event) {
        const safeType = role !== 'button' || (element.localName === 'button'
          && (element.type === 'button' || (opening && !element.form && element.type === 'submit')));
        if (safeType && element.isConnected && element.contains(event.target)) {
          allowed = true;
        } else {
          event.preventDefault();
          event.stopImmediatePropagation();
        }
      }
      window.addEventListener('click', guard, true);
      try {
        await v.act();
        if (!allowed) throw new Error('No matching activation');
      } finally {
        window.removeEventListener('click', guard, true);
      }
    }, { element, item, role, opening: name === pitch }));
  }

  async function confirmDialog(name) {
    await expect(dialog).toBeVisible();
    // Focus can move after activation. Observe late output without moving the cursor.
    const entered = () => record.events.slice(dialogStart).some(event => event.readerOutput.value?.some(phrase =>
      phrase.startsWith('dialog, ') && phrase.split(', ')[1] === name));
    if (!entered()) {
      await expect.poll(async () => {
        await sample('orientation');
        return entered();
      }, { timeout: 1500, message: 'Dialog context unconfirmed' }).toBe(true);
    }
  }

  return {
    find, activate, confirmDialog, stop, sample,
    press,
    assist: () => issue('assistedSelection', 'selectOption ' + record.topic,
      () => topic.selectOption({ label: record.topic }), 'Playwright'),
    close: () => virtual.evaluate(v => v.stop()),
  };
}
