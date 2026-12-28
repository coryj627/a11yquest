import { hash } from 'node:crypto';
import { unsafeGuestAction } from './interactive.mjs';

// These are subjects, never verbs. Only an explicit final expansion can
// propose one. This does not change the address or transaction policies.
export function panelSubject(name) {
  return /^billing (?:address|details|history|information|summary)$/i.test(name);
}

/* author */export function panelAllowed(name, retain = false) {
/* author */  return panelSubject(name) || (retain && !unsafeGuestAction(name));
/* author */}
// A guest can be sealed only between completed reads. The host increments
// pending before DNS and releases it only after the whole response or
// disposal of the permitted start redirect. Failed reads stay locked.
export const panelGuards = new WeakMap();

// Playwright runs this function on the matched button. Verify both ends
// of the same relationship at preparation, dispatch and confirmation.
function panelPair(button, { element, name, prior, expanded }) {
  const unique = id => id && id.length <= 128 && !/\s/.test(id) &&
    document.querySelectorAll('#' + CSS.escape(id)).length === 1;
  const visible = { visibilityProperty: true, opacityProperty: true };
  // innerText alone includes transparent descendants. Require the whole
  // button label to render and at least one visible text run in the panel.
  const renderedText = (root, all) => {
    const nodes = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    for (let node = nodes.nextNode(); node; node = nodes.nextNode()) {
      if (!node.data.trim()) continue;
      range.selectNodeContents(node);
      const shown = node.parentElement.checkVisibility(visible) &&
        Array.from(range.getClientRects()).some(rect => rect.width && rect.height);
      if (shown !== all) return shown;
    }
    return all;
  };
  const id = button.getAttribute('aria-controls');
  if (button !== (prior?.button ?? element) || !button.matches('button[type="button" i]') || button.type !== 'button' ||
      button.ariaExpanded !== String(expanded) || button.innerText.trim() !== name ||
      !button.checkVisibility(visible) || button.closest('a,[inert],[aria-disabled="true" i]') ||
      button.matches(':disabled,[form],[formaction],[formmethod],[command],[commandfor],[popovertarget],[aria-haspopup],[aria-pressed]') ||
      button.querySelector('a,button,input,select,textarea,[role=button],[role=link]') ||
      !unique(button.id) || !unique(id) || !renderedText(button, true)) return;
  const panel = document.getElementById(id);
  if (!panel.matches('[role=region]') || panel.getAttribute('aria-labelledby') !== button.id ||
      panel.contains(button) || button.contains(panel) || panel.hidden !== !expanded ||
      panel.checkVisibility(visible) !== expanded || (expanded && !renderedText(panel, false)) ||
      document.querySelectorAll('[aria-controls~="' + CSS.escape(id) + '"]').length !== 1) return;
  if (prior) return panel === prior.panel && button.id === prior.ids[0] && id === prior.ids[1];
  return { button, panel, ids: [button.id, id] };
}

export async function preparePanel(page, target, element, step) {
  const timeout = 3000;
  const state = panelGuards.get(page);
  const name = step.control.name;
  if (!state || state.pin || state.pending || !panelAllowed(name, true)) throw new Error();
  const pin = await target.evaluateHandle(panelPair, { element, name, expanded: false }, { timeout });
  const ids = await pin.evaluate(value => value?.ids);
  if (!ids) throw new Error();
  const digest = hash('sha256', JSON.stringify(ids));
  if (step.sealedPanel !== true && step.sealedPanel !== digest) throw new Error();
/* author */  if (step.replacesPanel === digest) throw new Error();
  const region = page.getByRole('region', { name, exact: true });
  if (await region.count()) throw new Error();
  // No await between checking outstanding work and locking the guest.
  if (state.pin || state.pending) throw new Error();
  Object.assign(state, { pin, digest, region });
  return {
    async act() {
      if (!await target.evaluate(panelPair, { name, prior: pin, expanded: false }, { timeout })) throw new Error();
      await element.click({ timeout });
    },
    dispose: () => element.dispose(),
  };
}

export async function verifyPanel(page, target, name) {
  const { pin, digest, region } = panelGuards.get(page);
  const timeout = 3000;
  await region.waitFor({ state: 'visible', timeout });
  if (!await target.evaluate(panelPair, { name, prior: pin, expanded: true }, { timeout }) ||
      !await region.evaluate((panel, prior) => panel === prior.panel, pin, { timeout })) throw new Error();
  return digest;
}
