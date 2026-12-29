// Executed from a separately reviewed extraction in a new process.
import { closeSync, fstatSync, openSync, readFileSync } from 'node:fs';
import { chromium, expect } from '@playwright/test';
import { checkStep, fingerprint, guest, ready } from './application-runtime.mjs';
import { interactiveTarget, prepareInteractive, verifyInteractive } from '../../skills/a11yquest-playwright/scripts/interactive-actions.mjs';
import { observedContainers, verifyDiscovered } from '../../skills/a11yquest-playwright/scripts/discovered.mjs';

const byRole = (root, { role, name }) => root.getByRole(role, { name, exact: true });

let stage = 'review';

async function repeat({ page, guard }, steps) {
  const verified = [];
  await ready({ page, guard }, steps[0].control);
  for (const step of steps) {
    stage = 'action ' + (verified.length + 1);
    checkStep(step);
    const target = await interactiveTarget(page, step, byRole, observedContainers);
    const pinned = await prepareInteractive(page, target, step);
    try {
      guard.confirm();
      if (step.url) guard.arm(step.url);
      await pinned.act();
    } finally { await pinned.dispose(); }
    stage = 'effect ' + (verified.length + 1);
    if (step.url) {
      await page.waitForURL(url => url.href === step.url);
      await verifyDiscovered(page, target, step, byRole, expect);
    } else {
      await verifyInteractive(page, step, byRole, observedContainers);
    }
    guard.confirm();
    verified.push(step);
  }
  return verified;
}

async function main() {
  const [permission, review, path, probe] = process.argv.slice(2);
  const narrow = probe === '--probe-320';
  const expected = JSON.parse(readFileSync(new URL('../../journey.json', import.meta.url)));
  if (process.argv.length !== (narrow ? 6 : 5) || permission !== '--allow-once' || review !== fingerprint(expected)) {
    throw Error('Fresh approval required');
  }
  stage = 'application';
  const fd = openSync(path, 'r');
  let responses;
  try {
    const info = fstatSync(fd);
    if (!info.isFile() || info.size > 16 * 1024 ** 2) throw Error('Inventory limit');
    responses = JSON.parse(readFileSync(fd));
  } finally { closeSync(fd); }
  const result = await guest(chromium, expected.start, responses, expected, browser => repeat(browser, expected.steps), narrow);
  console.log(JSON.stringify({ verified: result.steps.length, responses: result.received.length, input: 'click', width: narrow ? 320 : 1280 }));
}

main().catch(() => {
  console.error('Application replay stopped at ' + stage + '. No successful replay recorded.');
  process.exitCode = 1;
});
