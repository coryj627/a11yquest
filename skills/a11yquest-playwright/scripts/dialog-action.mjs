import { nativeDialogs, unsafeGuestAction } from './interactive.mjs';
import { modalPins, verifyModal } from './dialog-launcher.mjs';
import { choiceRoles } from './heading-choice.mjs';

// The closed-over guard and node handles are host evidence. Nothing
// supplied in the plan, page or model response can create either.
export async function dismissalTarget(page, step, byRole, containers) {
  await verifyModal(page, { shows: step.within });
  const scope = byRole(page, step.within);
  const [modal] = await scope.ariaSnapshotJSON({ timeout: 3000 });
  let matches = 0;
  function inspect(nodes, nested) {
    for (const node of nodes) {
      if (typeof node === 'string') continue;
      if (choiceRoles.has(node.role) && node.name?.toLowerCase() === step.control.name.toLowerCase()) {
        if (nested || node.role !== 'button') throw new Error('dismiss');
        matches++;
      }
      if (node.children) inspect(node.children, nested || containers.includes(node.role));
    }
  }
  inspect(modal.children ?? [], false);
  const target = byRole(scope, step.control);
  if (matches !== 1 || await target.count() !== 1) throw new Error('dismiss');
  return target;
}

export async function prepareNativeDialog(page, target, element, step) {
  const guard = nativeDialogs.get(page);
  const closing = step.check === 'dismiss';
  const prior = modalPins.get(page);
  if (!guard?.ready || closing !== Boolean(prior) || closing !== Boolean(guard.locked)) throw new Error('dismiss');
  guard.locked = true;
  const timeout = 3000;
  const handle = await target.evaluateHandle((button, { pinned, prior, name }) => {
    // Check HTML's actual command target and the rendered node. Reject
    // other activation paths, even if their handlers would be blocked.
    const dialog = button.commandForElement;
    const id = button.getAttribute('commandfor');
    if (button !== pinned || !(button instanceof HTMLButtonElement) || button.type !== 'button' ||
        button.innerText.trim() !== name || button.childElementCount || button.form ||
        button.matches('[name],[value],[form],[formaction],[popovertarget],[aria-pressed],[aria-labelledby],[aria-describedby]') ||
        button.closest('a,form,[role=form],[inert],[aria-busy="true" i],[aria-disabled="true" i]') ||
        !(dialog instanceof HTMLDialogElement) || !id || /\s/.test(id) || dialog.id !== id ||
        document.querySelectorAll('#' + CSS.escape(id)).length !== 1 ||
        dialog.matches('[role],[aria-modal="false" i],[aria-describedby],[aria-labelledby]') ||
        dialog.closest('form,[role=form]') || dialog.querySelector('form,[role=form],input,select,textarea,a[href]') ||
        dialog.returnValue !== '' || document.querySelector('script,meta[http-equiv="refresh" i]') ||
        [...document.querySelectorAll('*')].some(el => el.shadowRoot || el.getAttributeNames().some(key => key.startsWith('on')))) return;
    if (prior) {
      if (button.command !== 'close' || dialog !== prior.dialog || !dialog.contains(button) ||
          !dialog.matches(':modal') || !dialog.contains(document.activeElement)) return;
    } else if (button.command !== 'show-modal' || button.ariaHasPopup !== 'dialog' ||
        button.getAttribute('aria-controls') !== id || button.ariaExpanded !== null ||
        dialog.contains(button) || button.contains(dialog) || dialog.open || dialog.checkVisibility()) return;
    // textContent alone can join a warning and button into one word.
    // Keep both the combined text and the separate text nodes.
    const text = document.createNodeIterator(dialog, NodeFilter.SHOW_TEXT);
    const words = [dialog.textContent, dialog.innerText];
    for (let node = text.nextNode(); node; node = text.nextNode()) words.push(node.data);
    for (const el of [button, dialog, ...dialog.querySelectorAll('*')]) {
      words.push(el.ariaLabel, el.ariaDescription, el.title, el.alt);
    }
    const copy = words.join(' ');
    return { button, dialog, id, role: 'dialog', expanded: null, copy };
  }, { pinned: element, prior, name: step.control.name }, { timeout });
  const copy = await handle.evaluate(value => value?.copy);
  if (!copy || unsafeGuestAction(copy) || /\b(?:approve|allow|grant|yes|terms|cookies?|permission|privacy|confirmation|agreement|authorization|charge|erase|discard)\b/i.test(copy)) {
    await handle.dispose();
    throw new Error('dismiss');
  }
  if (closing) await handle.dispose();
  else modalPins.set(page, handle);
  return { act: () => element.click({ timeout }), dispose: () => element.dispose() };
}

export async function verifyDismissal(page) {
  const pin = modalPins.get(page);
  if (!pin || !nativeDialogs.get(page)?.locked || page.frames().length !== 1 ||
      await page.getByRole('dialog').or(page.getByRole('alertdialog')).count() ||
      !await pin.evaluate(({ dialog, id, button }) =>
        dialog.isConnected && dialog.id === id && !dialog.open && !dialog.matches(':modal') &&
        !dialog.checkVisibility() && dialog.returnValue === '' && button.commandForElement === dialog &&
        button.isConnected && document.activeElement === button &&
        button.checkVisibility({ visibilityProperty: true, opacityProperty: true }))) throw new Error('dismissed');
}
