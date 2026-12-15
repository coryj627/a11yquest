import { expect } from '@playwright/test';
import { test } from './evidence.js';
import { openPitch, changeTopic, cancelPitch } from './virtual-route.js';
import { startReader, Interruption } from './virtual-reader.js';

const home = 'https://ilovethunderstorms.com/';
const paths = ['prepare/open', 'prepare/choose', 'cancel'];

test('ILTS-04 virtual reader', async ({ page, record, checkpoint }) => {
  const dialog = page.getByRole('dialog', { name: 'Pitch a storm story', exact: true });
  const topic = dialog.getByRole('combobox', { name: 'Topic', exact: true });
  const selected = name => topic.getByRole('option', { name, exact: true, selected: true });
  record.assistanceEnabled = process.env.ILTS04_ASSIST === 'topic';
  record.planRevision = 3;
  record.step = paths[0];
  const confirmed = [];
  let reader;

  function interrupt(reason) {
    const result = record.continuation ?? record.unassisted;
    Object.assign(result, {
      stoppedAt: record.step, reason, confirmed: [...confirmed],
      unreached: paths.slice(paths.indexOf(record.step) + 1),
      throughEvent: record.events.length,
    });
  }

  record.unassisted = { outcome: 'indeterminate' };
  try {
    await test.step(record.step, async () => {
      await page.goto(home);
      await checkpoint(record.step, 'load', 'goto homepage');
      await expect(page).toHaveURL(home);
      reader = await startReader(page, checkpoint, record);
      await openPitch(reader);
      confirmed.push(record.step);
    });

    record.step = paths[1];
    await test.step(record.step, async () => {
      const { before, after } = await changeTopic(reader, record.topic);
      await reader.sample('readback');
      if (after !== record.topic) {
        if (after !== before || await selected(before).count() !== 1) {
          reader.stop('Browser and reader could not confirm the requested change');
        }
        interrupt('Guidepup option activation left the original value selected');
        if (!record.assistanceEnabled) return;
        record.continuation = {
          actor: 'Playwright', step: record.step, action: 'selectOption ' + record.topic,
          assistanceReason: record.unassisted.reason, routeOutcome: 'indeterminate',
        };
        await reader.assist();
      }
      await expect(selected(record.topic)).toHaveCount(1);
      confirmed.push(record.step);
    });

    if (!confirmed.includes(record.step)) return;
    record.step = paths[2];
    await test.step(record.step, async () => {
      await cancelPitch(reader);
      await expect(page.getByRole('dialog')).toBeHidden();
      await expect(page).toHaveURL(home);
      await reader.sample('final');
      confirmed.push(record.step);
    });
    if (record.continuation) {
      Object.assign(record.continuation, { routeOutcome: 'partiallyBlocked', confirmed });
    } else {
      record.unassisted = { outcome: 'completed', confirmed };
    }
  } catch (error) {
    interrupt(error instanceof Interruption ? error.message : 'Execution or evidence error');
    if (!(error instanceof Interruption)) throw error;
  } finally {
    if (reader) await reader.close();
  }
});
