import { hash } from 'node:crypto';

// These are subjects, never verbs. Only an explicit final expansion can
// propose one. This does not change the address or transaction policies.
export function panelSubject(name) {
  return /^billing (?:address|details|history|information|summary)$/i.test(name);
}

// The host owns the network lock. Once a page enters this map it cannot
// start another request, including while checking the outcome.
export const sealedPanels = new WeakMap();

export async function preparePanel(page, target, element, step) {
  const timeout = 3000;
  if (sealedPanels.has(page) || !panelSubject(step.control.name)) throw new Error();
  const pin = await target.evaluateHandle((button, { prior, name }) => {
    const unique = id => id && id.length <= 128 && !/\s/.test(id) &&
      document.querySelectorAll('#' + CSS.escape(id)).length === 1;
    const id = button.getAttribute('aria-controls');
    if (button !== prior || !button.matches('button[type="button" i]') || button.type !== 'button' ||
        button.ariaExpanded !== 'false' || button.innerText.trim() !== name ||
        button.closest('a,[inert],[aria-disabled="true" i]') ||
        button.matches('[form],[formaction],[formmethod],[command],[commandfor],[popovertarget],[aria-haspopup],[aria-pressed]') ||
        button.querySelector('a,button,input,select,textarea,[role=button],[role=link]') ||
        !unique(button.id) || !unique(id)) return;
    const panel = document.getElementById(id);
    if (!panel.matches('[role=region][hidden]') || panel.getAttribute('aria-labelledby') !== button.id ||
        panel.contains(button) || button.contains(panel) || panel.checkVisibility() ||
        document.querySelectorAll('[aria-controls~="' + CSS.escape(id) + '"]').length !== 1) return;
    return { button, panel, ids: [button.id, id] };
  }, { prior: element, name: step.control.name }, { timeout });
  const ids = await pin.evaluate(value => value?.ids);
  if (!ids) throw new Error();
  const digest = hash('sha256', JSON.stringify(ids));
  if (step.sealedPanel !== true && step.sealedPanel !== digest) throw new Error();
  const region = page.getByRole('region', { name: step.control.name, exact: true });
  if (await region.count()) throw new Error();
  sealedPanels.set(page, { pin, digest, region });
  return {
    async act() {
      if (!await target.evaluate((button, value) => button === value.button &&
          button.type === 'button' && button.ariaExpanded === 'false' &&
          button.getAttribute('aria-controls') === value.panel.id && value.panel.hidden, pin, { timeout })) throw new Error();
      await element.click({ timeout });
    },
    dispose: () => element.dispose(),
  };
}

export async function verifyPanel(page, target) {
  const { pin, digest, region } = sealedPanels.get(page);
  const timeout = 3000;
  await region.waitFor({ state: 'visible', timeout });
  if (!await target.evaluate((button, value) => button === value.button && button.type === 'button' &&
      button.id === value.ids[0] && button.getAttribute('aria-controls') === value.ids[1] &&
      button.ariaExpanded === 'true', pin, { timeout })) throw new Error();
  if (!await region.evaluate((panel, { panel: prior, ids }) => panel === prior && !panel.hidden &&
      panel.id === ids[1] && panel.getAttribute('aria-labelledby') === ids[0] &&
      ids.every(id => document.querySelectorAll('#' + CSS.escape(id)).length === 1) &&
      panel.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && !!panel.innerText.trim(),
      pin, { timeout })) throw new Error();
  return digest;
}
