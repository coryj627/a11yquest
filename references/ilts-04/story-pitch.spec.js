import { expect } from '@playwright/test';
import { test } from './evidence.js';

test('ILTS-04: Change the story pitch topic and cancel', async ({ page, checkpoint }, info) => {
  const home = 'https://ilovethunderstorms.com/';
  const pitch = page.getByRole('button', { name: 'Pitch a storm story', exact: true });
  const dialog = page.getByRole('dialog');

  await test.step('prepare/open', async () => {
    await page.goto(home);
    await expect(page).toHaveURL(home);
    await checkpoint('prepare/open', 'homepage', 'goto homepage');

    await expect(pitch).toBeVisible();
    await checkpoint('prepare/open', 'entry');
    await pitch.click();
    try {
      await expect(dialog).toBeVisible();
      await expect(dialog).toHaveAccessibleName('Pitch a storm story');
    } finally {
      await checkpoint('prepare/open', 'dialog', 'click Pitch a storm story');
    }
  });

  await test.step('prepare/choose', async () => {
    const topic = dialog.getByRole('combobox', { name: 'Topic', exact: true });
    const option = { name: info.project.metadata.topic, exact: true };

    await expect(topic.getByRole('option', { ...option, selected: false })).toHaveCount(1);
    await topic.selectOption({ label: option.name });
    await checkpoint('prepare/choose', 'selection', `selectOption ${option.name}`);
    await expect(topic.getByRole('option', { ...option, selected: true })).toHaveCount(1);
  });

  await test.step('cancel', async () => {
    const cancel = dialog.getByRole('button', { name: 'Cancel', exact: true });
    await expect(cancel).toHaveJSProperty('type', 'button');
    await cancel.click();
    await checkpoint('cancel', 'cancellation', 'click Cancel');
    await expect(dialog).toBeHidden();
    await expect(page).toHaveURL(home);
    await expect(pitch).toBeVisible();
    await checkpoint('cancel', 'final');
  });
});
