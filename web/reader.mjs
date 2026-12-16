// Assembled only with the screened reference strategies. The browser can
// veto an activation. Only Guidepup can find the next control and act on it.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { chromium, expect } from '@playwright/test';
import { startReader, identify, Interruption } from './virtual-reader.js';
import { openPitch, changeTopic, cancelPitch } from './virtual-route.js';
import { restrictRequests } from './network.mjs';

async function followLinks(page, plan, record, issue) {
  const bundle = createRequire(import.meta.url).resolve('@guidepup/virtual-screen-reader/browser.js');
  const src = 'data:text/javascript;base64,' + readFileSync(bundle, 'base64');
  let reader, current, offset;

  async function command(name, send) {
    const event = issue(name);
    await send();
    event.dispatch = 'sent';
    if (name === 'act') return;
    current = await reader.evaluate(async (r, start) => ({
      item: await r.itemText(), phrase: await r.lastSpokenPhrase(), speech: (await r.spokenPhraseLog()).slice(start),
    }), offset);
    offset += current.speech.length;
    event.position = current.item;
    event.readerOutput = current.speech;
  }

  async function attach() {
    offset = 0;
    reader = await page.evaluateHandle(async source => (await import(source)).virtual, src);
    await command('start', () => reader.evaluate(r => r.start({ container: document.body })));
  }

  async function find({ role, name }) {
    const move = role === 'heading' ? 'moveToNextHeading' : 'moveToNextLink';
    for (let i = 0; i <= 24; i++) {
      if (identify(current, role, name)) return;
      if (i === 24 || current.phrase.startsWith('end of document')) throw new Interruption('search');
      await command(move, () => reader.evaluate((r, m) => r.perform(r.commands[m]), move));
    }
  }

  await attach();
  for (const [i, { control, url, shows }] of plan.steps.entries()) {
    if (i === 1) await find({ role: 'heading', name: control.name });
    await find(control);
    const link = page.getByRole('link', { name: control.name, exact: true });
    await expect(link).toHaveJSProperty('href', url);
    await command('act', async () => reader.evaluate(async (r, { node, name, url }) => {
      if (await r.itemText() !== name) throw new Error();
      let allowed = false;
      function guard(e) {
        if (!allowed && node.contains(e.target) && node.href === url) allowed = true;
        else { e.preventDefault(); e.stopImmediatePropagation(); }
      }
      window.addEventListener('click', guard, true);
      try { await r.act(); if (!allowed) throw new Error(); }
      finally { window.removeEventListener('click', guard, true); }
    }, { node: await link.elementHandle(), name: control.name, url }));
    await page.waitForURL(url);
    await expect(page.getByRole(shows.role, { name: shows.name, exact: true })).toBeVisible();
    await attach();
    await find(shows);
    record.confirmed++;
  }
  await reader.evaluate(r => r.stop());
}

export async function runReader(plan, strategy) {
  const browser = await chromium.launch();
  const record = { target: 'reader', outcome: 'interrupted', events: [], environment: {}, sources: {},
    confirmed: 0, commands: 0, blockedRequests: 0 };
  const start = performance.now();
  const context = await browser.newContext({ serviceWorkers: 'block', acceptDownloads: false, locale: 'en-US' });
  const closePages = () => Promise.all(context.pages().map(page => page.close()));
  const timer = setTimeout(() => closePages().catch(() => {}), plan.limits.timeoutMs);
  function issue(command) {
    if (record.commands >= plan.limits.maxCommands) throw new Interruption('limit');
    const event = { step: plan.steps[record.confirmed]?.path, command, dispatch: 'uncertain' };
    if (command) record.commands++;
    record.events.push(event);
    return event;
  }
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(5000);
    await restrictRequests(page, new URL(plan.start).origin, record);
    const response = await page.goto(plan.start, { timeout: 15000 });
    assert(response.ok() && page.url() === plan.start);
    if (strategy === 'pitch') {
      record.topic = plan.steps[1].value;
      const reader = await startReader(page, (_, label, command, reading) => {
        Object.assign(issue(command), { label, readerOutput: reading.output, position: reading.position,
          dispatch: reading.dispatch });
        if (record.commands >= plan.limits.maxCommands) throw new Interruption('limit');
      }, record);
      await openPitch(reader);
      record.confirmed++;
      const { after } = await changeTopic(reader, record.topic);
      if (after !== record.topic) throw new Interruption('selection');
      await expect(page.getByRole('combobox', { name: 'Topic', exact: true }).getByRole('option',
        { name: record.topic, exact: true, selected: true })).toHaveCount(1);
      record.confirmed++;
      await cancelPitch(reader);
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expect(page).toHaveURL(plan.start);
      record.confirmed++;
      await reader.close();
    } else {
      assert.equal(strategy, 'links');
      await followLinks(page, plan, record, issue);
    }
    record.outcome = 'completed';
  } catch (error) {
    record.reason = error instanceof Interruption && error.message === 'selection' ? 'selection' : 'unconfirmed';
  } finally {
    clearTimeout(timer);
    record.elapsedMs = Math.round(performance.now() - start);
    // End page activity, then drain response handlers before disposing
    // their request client. Closing the browser first can lose the whole run.
    try {
      await closePages();
      await context.unrouteAll({ behavior: 'wait' });
      await context.close();
    } finally { await browser.close(); }
  }
  return record;
}
