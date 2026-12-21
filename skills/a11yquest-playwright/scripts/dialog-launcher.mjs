import { unsafeGuestAction } from './interactive.mjs';

// The dialog is the final effect. Keep node identity in this page's
// execution context until the guest closes, never in a receipt or ZIP.
const modalPins = new WeakMap();
/* dismiss */export { modalPins };

export async function prepareLauncher(page, target, element) {
  const timeout = 3000;
  const pin = await target.evaluateHandle((button, pinned) => {
    if (button !== pinned || button.localName !== 'button' || button.type !== 'button' ||
        button.form || button.hasAttribute('form') || button.hasAttribute('formaction') ||
        button.hasAttribute('popovertarget') || button.hasAttribute('commandfor') ||
        button.hasAttribute('aria-pressed') || button.ariaHasPopup !== 'dialog' ||
        ![null, 'false'].includes(button.ariaExpanded) ||
        button.closest('a[href],form,[role=form],[inert],[aria-busy="true" i],[aria-disabled="true" i]')) return;
    const id = button.getAttribute('aria-controls');
    if (!id || /\s/.test(id)) return;
    const matches = document.querySelectorAll('#' + CSS.escape(id));
    const dialog = matches[0];
    if (matches.length !== 1 || dialog.contains(button) || button.contains(dialog) ||
        dialog.checkVisibility() || dialog.hasAttribute('open')) return;
    const role = dialog.role || (dialog.localName === 'dialog' ? 'dialog' : null);
    if (!['dialog', 'alertdialog'].includes(role) ||
        (dialog.localName !== 'dialog' && dialog.ariaModal !== 'true')) return;
    return { button, dialog, id, role, expanded: button.ariaExpanded };
  }, element, { timeout });
  try {
    if (!await pin.evaluate(value => Boolean(value)) || unsafeGuestAction(await element.innerText())) throw new Error('launcher');
    modalPins.set(page, pin);
    return {
      act: () => element.click({ timeout }),
      dispose: () => element.dispose(),
    };
  } catch (error) {
    await pin.dispose();
    throw error;
  }
}

export async function verifyModal(page, step) {
  const pin = modalPins.get(page);
  const modal = page.getByRole('dialog').or(page.getByRole('alertdialog'));
  if (!pin || page.frames().length !== 1 || await modal.count() !== 1 || !await modal.isVisible()) throw new Error('modal');
  const timeout = 3000;
  const [node] = await modal.ariaSnapshotJSON({ timeout });
  if (!node?.name || unsafeGuestAction(node.name) ||
      (step.shows && (step.shows.name !== node.name || step.shows.role !== node.role))) throw new Error('modal');
  const verified = await modal.evaluate((el, { pin, role }) => {
    const { button, dialog, id, expanded } = pin;
    const active = document.activeElement;
    return el === dialog && role === pin.role && el.id === id &&
      document.querySelectorAll('#' + CSS.escape(id)).length === 1 &&
      button.isConnected && button.ariaHasPopup === 'dialog' && button.getAttribute('aria-controls') === id &&
      (expanded === null && button.ariaExpanded === null || button.ariaExpanded === 'true') &&
      (el.localName === 'dialog' ? el.matches(':modal') : el.ariaModal === 'true') &&
      el.ariaModal !== 'false' && el.contains(active) && active !== el &&
      active.checkVisibility({ visibilityProperty: true, opacityProperty: true }) &&
      !active.closest('[inert],[aria-hidden="true" i],[aria-disabled="true" i]');
  }, { pin, role: node.role }, { timeout });
  if (!verified) throw new Error('modal');
  return { role: node.role, name: node.name };
}
