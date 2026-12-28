import { preparePanel, verifyPanel } from './sealed-panel.mjs';
import { choiceRoles, locateChoice, prepareChoice, verifyChoice } from './heading-choice.mjs';
import { dismissalTarget, prepareNativeDialog, verifyDismissal } from './dialog-action.mjs';
import { prepareLauncher, verifyModal } from './dialog-launcher.mjs';
import { prepareAction } from './discovered.mjs';

const pointerPositions = new WeakMap();

// The shorter name is a possible conflict, never a fallback target.
export function navigationBase(label) {
  return label.replace(/ (?:link|button|dialog|menu)$/i, '');
}

// A pinned path alone would miss a new match in another navigation
// landmark. Use the same candidate set before deciding and before clicking.
export function navigationCandidate({ role, name, within }, navigation, label) {
  const normalize = value => value.toLowerCase().trim().replace(/\s+/g, ' ');
/* page link */  if (navigation.area === 'page') return choiceRoles.has(role) && normalize(name) === normalize(label);
/* sidebar */  if (navigation.area === 'sidebar') return choiceRoles.has(role) && normalize(name) === normalize(label) &&
/* sidebar */    within.some(s => s.role === 'complementary') && !within.some(s => ['banner', 'contentinfo'].includes(s.role));
  const nav = within.findIndex(s => s.role === 'navigation');
/* section */
  if (navigation.section) {
    const side = navigation.area === 'side';
    const landmark = side ? 'complementary' : 'banner';
    const excluded = side ? ['banner', 'contentinfo'] : ['main', 'complementary', 'contentinfo'];
    if (nav < 1 || !within.slice(0, nav).some(s => s.role === landmark) ||
        within.some(s => excluded.includes(s.role)) ||
        !within.slice(nav + 1).some(s => ['region', 'group'].includes(s.role) &&
          s.name && normalize(s.name) === normalize(navigation.section))) return false;
    // An alternative control can veto the click but can never receive it.
    return ['link', 'button', 'menuitem', 'tab', 'checkbox', 'radio', 'switch', 'combobox', 'listbox',
      'textbox', 'searchbox', 'spinbutton', 'slider'].includes(role) &&
      [normalize(label), navigationBase(normalize(label))].includes(normalize(name));
  }
/* end section */
  return navigation.area === 'header' && nav > 0 && within.slice(0, nav).some(s => s.role === 'banner') &&
    !within.some(s => ['main', 'complementary', 'contentinfo'].includes(s.role)) &&
    role === 'link' && normalize(name) === normalize(label);
}

// Shared by the authoring browser and the standalone test. Scope by the
// rendered ancestor chain, including unnamed landmarks, on every read.
export async function interactiveTarget(page, step, byRole, containers) {
/* dismiss */  if (step.check === 'dismiss') return dismissalTarget(page, step, byRole, containers);
  if (page.frames().length !== 1 || await page.getByRole('dialog').or(page.getByRole('alertdialog')).count()) {
    throw new Error();
  }
  const scope = step.scopePath.reduce(byRole, page);
  const target = byRole(scope, step.control).filter({ visible: true });
  if (await target.count() !== 1) throw new Error();
  const paths = [];
/* panel */  let panelMatches = 0;
/* modal */  let launchers = 0;
/* choice */  const headings = [], controls = [];
/* navigation */  let candidates = 0;
  function collect(nodes, within) {
    for (const node of nodes) {
      if (typeof node === 'string') continue;
      const { role, name = '' } = node;
/* navigation */      if (step.navigation && navigationCandidate({ role, name, within }, step.navigation, step.control.name)) candidates++;
/* choice */      if (step.choice && role === 'heading') headings.push({ name, level: node.level, within });
/* choice */      if (step.choice && choiceRoles.has(role)) controls.push({ role, name, within });
/* modal */      if (step.check === 'dialog' && choiceRoles.has(role) &&
/* modal */          [step.control.name.toLowerCase(), navigationBase(step.control.name).toLowerCase()].includes(name.toLowerCase())) launchers++;
/* panel */      if (step.sealedPanel && choiceRoles.has(role) && name.toLowerCase() === step.control.name.toLowerCase()) panelMatches++;
      if (role === step.control.role && name === step.control.name) paths.push(within);
      if (node.children) collect(node.children, containers.includes(role) ? [...within, { role, name }] : within);
    }
  }
  collect(await page.ariaSnapshotJSON({ timeout: 3000 }), []);
/* panel */  if (step.sealedPanel && panelMatches !== 1) throw new Error();
/* navigation */  if (step.navigation && candidates !== 1) throw new Error();
/* choice */  if (step.choice) {
/* choice */    const found = locateChoice({ name: step.control.name, choiceHeading: step.choice.heading }, headings, controls);
/* choice */    if (found.reason || found.item.role !== step.control.role || found.choice.level !== step.choice.level ||
/* choice */        found.choice.depth !== step.choice.depth || found.choice.heading !== step.choice.heading) throw new Error('choiceScope');
/* choice */  }
/* modal */  if (step.check === 'dialog' && launchers !== 1) throw new Error('competingControl');
  if (paths.filter(path => JSON.stringify(path) === JSON.stringify(step.scopePath)).length !== 1) throw new Error();
  return target;
}

export async function prepareInteractive(page, target, step) {
  if (step.url) return prepareAction(page, target, step);
  const timeout = 3000;
  const element = await target.elementHandle({ timeout });
  try {
    if (!await element.isVisible() || !await element.isEnabled()) throw new Error();
    const { input, control } = step;
    const checked = input === 'check';
/* panel */    if (step.sealedPanel) return await preparePanel(page, target, element, step);
/* dismiss */    if (step.nativeFrom !== undefined || step.check === 'dismiss') return await prepareNativeDialog(page, target, element, step);
/* modal */    if (step.check === 'dialog') return await prepareLauncher(page, target, element);
/* choice */    if (step.choice) return await prepareChoice(page, target, step, element);
    if (!await element.evaluate((el, action) => {
      if (!el.isConnected || el.closest('[inert], [aria-disabled="true" i]')) return false;
      if (action.control.role === 'checkbox') {
        return el.matches('input[type=checkbox]') && !el.indeterminate &&
          el.checked === (action.input === 'uncheck') && !el.hasAttribute('aria-checked');
      }
      if (action.control.role === 'link') return el.matches('a[href]') && el.href === action.anchor &&
        !el.hasAttribute('ping') && !el.hasAttribute('download') && (!el.target || el.target === '_self');
      return el.matches('button, input[type=button]') && el.type === 'button' &&
        (action.input !== 'click' || el.ariaExpanded === 'false');
    }, step)) throw new Error();
    if (control.role === 'checkbox' && await target.isChecked() === checked) throw new Error();
    if (!await target.evaluate((el, prior) => el === prior, element, { timeout })) throw new Error();
    return {
/* passive */      element,
      async act() {
        if (input === 'focus') await element.focus();
        else if (input === 'hover') {
          // Headless Chromium can report :hover as false even after a real
          // pointer move. Require a trusted event on this exact element and
          // hit-test its coordinates again after the interaction.
          const point = await element.evaluateHandle(el => {
            const position = {};
            el.addEventListener('pointermove', e => {
              if (e.isTrusted) Object.assign(position, { x: e.clientX, y: e.clientY });
            }, { capture: true, once: true });
            return position;
          });
          try {
            await element.hover({ timeout });
            const { x, y } = await point.jsonValue();
            if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error();
            pointerPositions.set(page, { x, y });
          } finally { await point.dispose(); }
        }
        else if (input === 'check') await element.check({ timeout });
        else if (input === 'uncheck') await element.uncheck({ timeout });
        else if (input === 'click') await element.click({ timeout });
        else throw new Error();
/* passive */        if (step.protectedAnchor && !await target.evaluate((el, prior) => el === prior, element, { timeout })) throw new Error();
      },
      dispose: () => element.dispose(),
    };
  } catch (error) {
    await element.dispose();
    throw error;
  }
}

export async function verifyInteractive(page, step, byRole, containers) {
/* dismiss */  if (step.check === 'dismiss') return verifyDismissal(page);
/* modal */  if (step.check === 'dialog') return verifyModal(page, step);
  const target = await interactiveTarget(page, step, byRole, containers);
  const timeout = 3000;
  if (!await target.isVisible() || !await target.isEnabled()) throw new Error();
/* choice */  if (step.choice) return verifyChoice(page, target, step, true);
  if (step.check === 'disclosure') {
/* panel */    if (step.sealedPanel) return verifyPanel(page, target, step.control.name);
    await target.and(page.locator('[aria-expanded=true]')).waitFor({ state: 'visible', timeout });
  }
  if (step.check === 'checked') {
    const checked = step.input === 'check';
    if (await target.isChecked() !== checked ||
        await target.and(page.getByRole('checkbox', { checked })).count() !== 1) throw new Error();
  }
  const point = pointerPositions.get(page);
  if (!await target.evaluate((el, { action, point }) => {
    if (action.anchor && el.href !== action.anchor) return false;
/* passive */    if (action.protectedAnchor && (!el.matches('a[href]') || el.hasAttribute('ping') ||
/* passive */        el.hasAttribute('download') || (el.target && el.target !== '_self'))) return false;
    if (action.input === 'focus') return el === document.activeElement && el.matches(':focus');
    if (action.input === 'hover') return point && el.contains(document.elementFromPoint(point.x, point.y));
    if (action.check === 'disclosure') return el.ariaExpanded === 'true';
    return el.matches('input[type=checkbox]') && !el.indeterminate &&
      !el.hasAttribute('aria-checked') && el.checked === (action.input === 'check');
  }, { action: step, point }, { timeout })) throw new Error();
}
