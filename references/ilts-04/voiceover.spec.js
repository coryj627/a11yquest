import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { expect } from '@playwright/test';
import { test } from './evidence.js';
import { openPitch, changeTopic, cancelPitch } from './voiceover-route.js';
import { createReader, limits, Interruption, stop } from './voiceover-reader.js';

const home = 'https://ilovethunderstorms.com/';
const pitch = 'Pitch a storm story';
const paths = ['prepare/open', 'prepare/choose', 'cancel'];
const options = { retries: 1, capture: 'initial' }; // One dispatch, no Apple event retry.

async function desktopGuard(browser, page) {
  const session = await browser.newBrowserCDPSession();
  const { processInfo } = await session.send('SystemInfo.getProcessInfo');
  const pid = processInfo.find(p => p.type === 'browser').id;
  await session.detach();

  return async () => {
    // The VoiceOver caption panel itself can briefly be frontmost.
    const foreground = execFileSync('/usr/bin/osascript', ['-l', 'JavaScript', '-e', `
      ObjC.import("AppKit");
      const app = $.NSWorkspace.sharedWorkspace.frontmostApplication;
      app.processIdentifier === ${pid} ||
        ObjC.unwrap(app.executableURL.path) === "/System/Library/CoreServices/VoiceOver.app/Contents/MacOS/VoiceOver"
    `], { encoding: 'utf8' }).trim();
    if (foreground !== 'true' || page.url() !== home ||
        page.context().pages().length !== 1 || !await page.evaluate(() => document.hasFocus())) {
      stop('Lost the foreground test page');
    }
  };
}

function reading(value, reason) {
  return value ? { state: 'observed', value } : { state: 'missing', reason };
}

test('ILTS-04 VoiceOver', async ({ browser, page, checkpoint, record }, info) => {
  if (process.platform !== 'darwin' || process.env.ILTS04_VOICEOVER !== '1' ||
      info.config.workers !== 1 || info.project.retries !== 0) {
    throw new Error('Requires an opted-in, dedicated macOS desktop, one worker and zero retries');
  }
  const { voiceOver: vo } = await import('@guidepup/guidepup');
  const guard = await desktopGuard(browser, page);
  const trigger = page.getByRole('button', { name: pitch, exact: true });
  const dialog = page.getByRole('dialog', { name: pitch, exact: true });
  const topic = dialog.getByRole('combobox', { name: 'Topic', exact: true });
  const cancel = dialog.getByRole('button', { name: 'Cancel', exact: true });
  const selected = name => topic.getByRole('option', { name, exact: true, selected: true });
  Object.assign(record.environment, {
    macOS: execFileSync('/usr/bin/sw_vers', { encoding: 'utf8' }).trim(),
    node: process.version, guidepup: createRequire(import.meta.url)('@guidepup/guidepup/package.json').version,
    reader: 'macOS VoiceOver',
    voiceOverVersion: execFileSync('/usr/bin/defaults', [
      'read', '/System/Library/CoreServices/VoiceOver.app/Contents/Info', 'CFBundleShortVersionString',
    ], { encoding: 'utf8' }).trim(),
    capture: 'initial, full on load, dialog entry, menu opening and selection',
  });
  Object.assign(record.sources, {
    readerPosition: 'VoiceOver itemText', readerOutput: 'VoiceOver lastSpokenPhrase',
    commands: 'Guidepup VoiceOver after Playwright homepage load',
  });
  const confirmed = [];
  record.unassisted = { outcome: 'indeterminate', confirmed };
  record.planRevision = 3;
  record.assistanceEnabled = false;
  record.limits = limits;
  record.step = paths[0];
  let started = false;
  let reader;

  async function checkContext(input, action, startingValue) {
    if (record.step !== paths[0] && !await dialog.evaluate(el => el.contains(document.activeElement))) {
      stop('Focus left the named dialog');
    }
    if (action || input === 'ArrowDown') {
      const control = action === pitch ? trigger : action === 'Cancel' ? cancel : topic;
      if (!await control.evaluate(el => el === document.activeElement)) stop('Action focus mismatch');
      if (action === 'Cancel' && !await cancel.evaluate(el => el.type === 'button')) stop('Unsafe Cancel');
      if (action === pitch && await trigger.evaluate(el => el.type === 'submit' && !!el.form)) {
        stop('Unsafe opener');
      }
      if (action === pitch || action === 'Cancel') {
        await control.evaluate(el => { window.iltsAllowedButton = el; });
      }
      if (action === 'Topic') {
        if (await selected(startingValue).count() !== 1) stop('Starting value mismatch');
        const option = topic.getByRole('option', { name: record.topic, exact: true });
        if (await option.count() !== 1 || !await option.isEnabled()) stop('Option unavailable or ambiguous');
      }
    }
    await guard();
  }

  async function command(input, strategy, action, startingValue) {
    if (input !== 'load') await checkContext(input, action, startingValue);

    let sent = false;
    let item, phrase;
    try {
      if (input === 'load') await vo.capture(() => page.goto(home), { ...options, capture: true });
      else if (input === 'describeItem') await vo.perform(vo.keyboardCommands.describeItem, options);
      else if (input === 'Tab' || input === 'ArrowDown') await vo.press(input, options);
      else {
        // Native menus can report the old expanded item before the change lands.
        const transition = action === pitch || action === 'Topic' || action === record.topic;
        await vo[input](transition ? { ...options, capture: true } : options);
      }
      sent = true;
      item = await vo.itemText();
      phrase = await vo.lastSpokenPhrase();
      if (action === pitch || action === 'Cancel') {
        if (!await page.evaluate(() => window.iltsAllowedButton === null && !window.iltsVeto)) {
          stop('Expected button click was not confirmed');
        }
      }
      return { item, phrase };
    } finally {
      await checkpoint(record.step, input, input === 'load' ? 'goto homepage' : input, {
        actor: input === 'load' ? 'Playwright' : 'VoiceOver', strategy,
        dispatch: sent ? 'sent' : 'unknown',
        position: reading(item, 'No VoiceOver cursor text'),
        output: reading(phrase && [phrase], 'No reliable VoiceOver phrase'),
      });
    }
  }

  try {
    await vo.start();
    started = true;
    record.environment.voiceOverAsset = vo.version;
    await page.bringToFront();
    await page.addInitScript(() => {
      window.addEventListener('click', event => {
        const button = event.target.closest('button, [role="button"], input[type="submit"]');
        if (!button) return;
        if (button !== window.iltsAllowedButton || button !== document.activeElement) {
          window.iltsVeto = true;
          event.preventDefault();
          event.stopImmediatePropagation();
        }
        window.iltsAllowedButton = null;
      }, true);
      window.addEventListener('submit', event => {
        window.iltsVeto = true;
        event.preventDefault();
        event.stopImmediatePropagation();
      }, true);
    });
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
    record.step = paths[1];
    await test.step(record.step, async () => {
      const { before, after } = await changeTopic(reader, record.topic);
      await expect(selected(after)).toHaveCount(1);
      await expect(selected(before)).toHaveCount(0);
      confirmed.push(record.step);
    });
    record.step = paths[2];
    await test.step(record.step, async () => {
      await cancelPitch(reader);
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expect(page).toHaveURL(home);
      await expect(trigger).toBeVisible();
      await checkpoint(record.step, 'final', null, {
        position: { state: 'missing', reason: 'No reader command after Cancel' },
        output: { state: 'missing', reason: 'No reader command after Cancel' },
      });
      confirmed.push(record.step);
      record.unassisted.outcome = 'completed';
    });
  } catch (error) {
    Object.assign(record.unassisted, {
      reason: error instanceof Interruption ? error.message : 'Execution or evidence error',
      stoppedAt: record.step, unreached: paths.slice(paths.indexOf(record.step) + 1),
      throughEvent: record.events.length,
    });
    if (!(error instanceof Interruption)) throw error;
  } finally {
    if (started) await vo.stop();
  }
});
