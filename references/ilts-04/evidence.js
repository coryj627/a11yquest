import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, relative } from 'node:path';
import { test as base } from '@playwright/test';

const noReader = { state: 'notApplicable', reason: 'Browser only' };

// Retain Chromium's computed names and states, never AX IDs or text field values.
// The Playwright snapshot separately preserves the page's reading structure.
async function controls(session) {
  const { nodes } = await session.send('Accessibility.getFullAXTree');
  const roles = ['button', 'dialog', 'textbox', 'combobox', 'option'];
  return nodes
    .filter(node => !node.ignored && roles.includes(node.role.value))
    .map(node => ({
      role: node.role.value,
      name: node.name?.value,
      ...Object.fromEntries((node.properties ?? [])
        .filter(p => ['selected', 'disabled', 'expanded', 'required'].includes(p.name))
        .map(p => [p.name, p.value.value])),
    }));
}

async function browserState(page, session) {
  const [title, aria, widgets] = await Promise.all([
    page.title(), page.ariaSnapshotJSON(), controls(session),
  ]);
  const url = new URL(page.url());
  return { url: url.origin + url.pathname, title, aria, controls: widgets };
}

function domFocus() {
  const el = document.activeElement;
  if (!el) return null;
  return {
    tag: el.localName,
    label: el.labels?.[0]?.innerText.trim(),
    buttonText: el.localName === 'button' ? el.innerText.trim() : undefined,
    name: el.getAttribute('name'),
  };
}

function observation(result, reason) {
  return result.status === 'fulfilled' && result.value !== null
    ? { state: 'observed', value: result.value }
    : { state: 'missing', reason };
}

export const test = base.extend({
  checkpoint: async ({ page, browser }, use, info) => {
    const start = performance.now();
    const events = [];
    const session = await page.context().newCDPSession(page);
    const run = {
      format: 1, series: process.env.ILTS04_STARTED_AT,
      scriptSha256: createHash('sha256').update(await readFile(info.file)).digest('hex'),
      journey: { id: 'pitch', revision: 1 }, target: 'playwright',
      run: info.repeatEachIndex + 1, attempt: info.retry + 1,
      startedAt: new Date().toISOString(),
      environment: {
        browser: browser.browserType().name(), version: browser.version(),
        playwright: info.config.version, viewport: page.viewportSize(), locale: info.project.use.locale,
      },
      sources: {
        aria: 'Playwright ariaSnapshotJSON', controls: 'Chromium Accessibility.getFullAXTree',
        domFocus: 'document.activeElement', commands: 'Playwright actions',
      },
      events,
    };

    await use(async (step, checkpoint, input) => {
      const before = performance.now();
      const [state, focus] = await Promise.allSettled([
        browserState(page, session), page.evaluate(domFocus),
      ]);
      const ordinal = events.length + 1;
      events.push({
        ordinal, step, checkpoint, elapsedMs: before - start,
        captureMs: performance.now() - before,
        phase: 'unassisted', source: 'Playwright / Chromium',
        browserState: observation(state, 'Browser snapshot unavailable'),
        domFocus: observation(focus, 'Active element unavailable'),
        readerPosition: noReader, readerOutput: noReader,
        commands: { state: 'observed', value: input ? [{
          id: ordinal, actor: 'Playwright', strategy: 'browser', input, dispatch: 'sent',
        }] : [] },
      });
    });

    // Fixture teardown runs on assertion failures too. Preserve the observed prefix.
    run.journeyStatus = info.status;
    await writeFile(info.outputPath('evidence.json'), JSON.stringify(run, null, 2));
    if (events.some(e => e.browserState.state === 'missing' || e.domFocus.state === 'missing')) {
      throw new Error('Incomplete browser evidence. See evidence.json for missing observations.');
    }
    if (run.run === 1) {
      const directory = relative(process.cwd(), dirname(info.project.outputDir));
      console.log(`ILTS-04 results: ${directory}`);
    }
  },
});
