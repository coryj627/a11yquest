import { createRequire } from 'node:module';
import { release, machine } from 'node:os';
import { expect } from '@playwright/test';
import { test } from './evidence.js';
import { openPitch, changeTopic, cancelPitch } from './nvda-route.js';
import { createReader, Interruption, limits, stop } from './nvda-reader.js';

const home = 'https://ilovethunderstorms.com/';
const pitch = 'Pitch a storm story';
const steps = ['prepare/open', 'prepare/choose', 'cancel'];
const position = { state: 'missing', reason: 'NVDA itemText aliases the spoken phrase' };
const settings = { speech: { oneCore: { volume: 0 } }, virtualBuffers: { autoSayAllOnPageLoad: false } };

// NVDA uses Enter for the option and both buttons. Veto unexpected button
// clicks, form submission and text entry even if focus changes before delivery.
function restrictInput() {
  function veto(event) {
    window.iltsVeto = true;
    event.preventDefault();
    event.stopImmediatePropagation();
  }
  window.addEventListener('beforeinput', veto, true);
  window.addEventListener('submit', veto, true);
  window.addEventListener('click', event => {
    const button = event.target.closest('button, [role="button"], input[type="submit"]');
    if (!button) return;
    if (button !== window.iltsButton || button !== document.activeElement) veto(event);
    window.iltsButton = null;
  }, true);
}

test('ILTS-04 NVDA', async ({ page, record, checkpoint }, info) => {
  if (process.platform !== 'win32' || process.env.ILTS04_NVDA !== '1' ||
      info.config.workers !== 1 || info.project.retries !== 0) {
    throw new Error('Requires an opted-in, dedicated Windows desktop, one worker and zero retries');
  }
  const { nvda } = await import('@guidepup/guidepup');
  const trigger = page.getByRole('button', { name: pitch, exact: true });
  const dialog = page.getByRole('dialog', { name: pitch, exact: true });
  const topic = dialog.getByRole('combobox', { name: 'Topic', exact: true });
  const cancel = dialog.getByRole('button', { name: 'Cancel', exact: true });
  const selected = name => topic.getByRole('option', { name, exact: true, selected: true });
  Object.assign(record.environment, {
    windows: release(), machine: machine(), node: process.version, nodeArch: process.arch,
    guidepup: createRequire(import.meta.url)('@guidepup/guidepup/package.json').version,
    reader: 'NVDA', asset: nvda.version, settings, capture: 'initial on heading moves, full otherwise',
  });
  Object.assign(record.sources, {
    readerPosition: position.reason, readerOutput: 'NVDA lastSpokenPhrase',
    commands: 'Guidepup NVDA after Playwright homepage load',
  });
  const confirmed = [];
  Object.assign(record, {
    unassisted: { outcome: 'indeterminate', confirmed }, assistanceEnabled: false,
    planRevision: 3, limits, step: steps[0],
  });

  async function checkFocus(input, action) {
    if (record.step !== steps[0] && !await dialog.evaluate(el => el.contains(document.activeElement))) {
      stop('Focus left the named dialog');
    }
    if (action?.role === 'button') {
      const control = action.name === pitch ? trigger : cancel;
      const safe = await control.evaluate(el => {
        if (el !== document.activeElement || el.disabled || (el.form && el.type !== 'button')) return false;
        window.iltsButton = el;
        return true;
      });
      if (!safe) stop('Unsafe or unfocused button');
    }
    if (action?.role === 'comboBox' || action?.role === 'option' || input === 'ArrowDown') {
      if (!await topic.evaluate(el => el.localName === 'select' && el === document.activeElement)) {
        stop('Topic lost focus');
      }
      const controls = record.events.at(-1).browserState.value?.controls;
      const field = controls?.find(c => c.role === 'combobox' && c.name === 'Topic');
      if (field?.expanded !== (input !== 'Alt+ArrowDown')) stop('Unexpected Topic expansion state');
      if (input === 'Alt+ArrowDown') {
        const option = topic.getByRole('option', { name: record.topic, exact: true });
        if (await selected(action.value).count() !== 1 ||
            await option.count() !== 1 || !await option.isEnabled()) stop('Topic value or option mismatch');
      }
    }
    if (page.url() !== home || page.context().pages().length !== 1 ||
        !await page.evaluate(() => document.hasFocus() && !window.iltsVeto)) {
      stop('Lost the foreground homepage or input vetoed');
    }
  }

  async function command(input, strategy, action) {
    if (input !== 'load') await checkFocus(input, action);
    let sent = false;
    let phrase;
    try {
      if (input === 'load') await nvda.capture(() => page.goto(home), { capture: true });
      else if (input === 'nextHeading') await nvda.nextHeading({ capture: 'initial' });
      else if (input === 'reportCurrentFocus') await nvda.perform(nvda.keyboardCommands.reportCurrentFocus);
      else if (input === 'Enter') await nvda.act();
      else await nvda.press(input);
      sent = true;
      phrase = await nvda.lastSpokenPhrase();
      if (action?.role === 'button' &&
          !await page.evaluate(() => window.iltsButton === null && !window.iltsVeto)) {
        stop('Expected button click was not confirmed');
      }
      return phrase;
    } finally {
      await checkpoint(record.step, input, input === 'load' ? 'goto homepage' : input, {
        actor: input === 'load' ? 'Playwright' : 'NVDA', strategy, position,
        dispatch: sent ? 'sent' : 'unknown',
        output: phrase ? { state: 'observed', value: [phrase] } : { state: 'missing', reason: 'No NVDA phrase' },
      });
    }
  }

  let started = false;
  let reader;
  try {
    await nvda.start({ capture: true, settings });
    started = true;
    await page.addInitScript(restrictInput);
    await page.bringToFront();
    await test.step(record.step, async () => {
      const initial = await command('load', 'fresh guest session');
      await expect(page).toHaveURL(home);
      await expect(page).toHaveTitle('ILoveThunderStorms');
      await expect(page.getByRole('dialog')).toHaveCount(0);
      reader = createReader(initial, command);
      await openPitch(reader);
      await expect(dialog).toBeVisible();
      confirmed.push(record.step);
    });
    record.step = steps[1];
    await test.step(record.step, async () => {
      const { before, after } = await changeTopic(reader, record.topic);
      await expect(selected(after)).toHaveCount(1);
      await expect(selected(before)).toHaveCount(0);
      confirmed.push(record.step);
    });
    record.step = steps[2];
    await test.step(record.step, async () => {
      await cancelPitch(reader);
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expect(page).toHaveURL(home);
      await expect(trigger).toBeVisible();
      await checkpoint(record.step, 'final', null, {
        position, output: { state: 'missing', reason: 'No reader command after Cancel' },
      });
      confirmed.push(record.step);
      record.unassisted.outcome = 'completed';
    });
  } catch (error) {
    Object.assign(record.unassisted, {
      reason: error instanceof Interruption ? error.message : 'Execution or evidence error',
      stoppedAt: record.step, unreached: steps.slice(steps.indexOf(record.step) + 1),
      throughEvent: record.events.length,
    });
    if (!(error instanceof Interruption)) throw error;
  } finally {
    if (started) await nvda.stop();
  }
});
