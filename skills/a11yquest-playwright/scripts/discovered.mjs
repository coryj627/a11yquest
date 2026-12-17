// Shared by exploration and standalone replay. Keep these functions self-contained.
export function discoveredTarget(page, scope, step, byRole) {
  const target = byRole(scope, step.control);
  const image = page.locator('img, svg, [role=img]');
  if (['image', 'mixed'].includes(step.presentation)) return target.filter({ has: image });
  if (['text', 'other'].includes(step.presentation)) return target.filter({ hasNot: image });
  return target;
}

// Keep the final check and command on the same element. A fresh locator
// resolution after replacement could silently act on another control.
export async function prepareAction(page, target, step) {
  const timeout = 3000;
  const dialogs = page.getByRole('dialog').or(page.getByRole('alertdialog'));
  const inside = step.within?.role === 'dialog';
  if (await dialogs.count() !== Number(inside) || await target.count() !== 1) throw new Error();
  const element = await target.elementHandle({ timeout });
  try {
    if (!await element.isVisible() || !await element.isEnabled()) throw new Error();
    if (step.input === 'selectOption') {
      const option = target.getByRole('option', { name: step.value, exact: true });
      if (await option.count() !== 1 || !await option.isEnabled() ||
          !await option.evaluate((el, value) => el.label === value && el.value === value && !el.selected,
            step.value, { timeout })) throw new Error();
    }
    if (!await element.evaluate((el, action) => {
      if (action.input === 'fill') return ['search', 'text', 'textarea'].includes(el.type) && !el.readOnly && el.value === '';
      if (action.input === 'selectOption') return el.localName === 'select' && !el.multiple &&
        (action.initial === undefined || el.selectedOptions[0]?.label === action.initial);
      if (action.control.role === 'button') return el.type === 'button' &&
        (action.check !== 'expanded' || el.ariaExpanded === 'false');
      const image = el.querySelector('img, svg, [role=img]');
      const text = el.innerText?.trim();
      const presentation = image ? (text ? 'mixed' : 'image') : (text ? 'text' : 'other');
      return el.localName === 'a' && el.href === action.url && presentation === action.presentation &&
        !el.hasAttribute('download') && !el.hasAttribute('ping') && (!el.target || el.target === '_self');
    }, step)) throw new Error();
    if (!await target.evaluate((el, checked) => el === checked, element, { timeout })) throw new Error();
    return {
      async act() {
        if (step.input === 'fill') await element.fill(step.value, { timeout });
        else if (step.input === 'selectOption') await element.selectOption({ label: step.value }, { timeout });
        else await element.click({ timeout });
      },
      dispose: () => element.dispose(),
    };
  } catch (error) {
    await element.dispose();
    throw error;
  }
}

export async function verifyDiscovered(page, target, step, byRole, expect) {
  const inside = step.check === 'dialog' || (step.within?.role === 'dialog' && step.check === 'value');
  await expect(page.getByRole('dialog').or(page.getByRole('alertdialog'))).toHaveCount(Number(inside));
  if (step.check === 'closure' || step.shows?.role === 'heading') {
    const heading = page.getByRole('heading', { level: 1 });
    await expect(heading).toHaveCount(1);
    await expect(heading).toHaveAccessibleName(step.parentHeading ?? step.shows.name);
    await expect(heading).toBeVisible();
  } else if (step.check === 'expanded') {
    await expect(target).toHaveAttribute('aria-expanded', 'true');
    const menu = byRole(page, step.shows);
    await expect(menu.getByRole('link').or(menu.getByRole('button')).first()).toBeVisible();
  } else if (step.check === 'value') {
    await expect(target).toHaveValue(step.value);
    await expect(target).toBeEnabled();
  }
}
