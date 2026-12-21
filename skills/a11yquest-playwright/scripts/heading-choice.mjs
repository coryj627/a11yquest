// Used in exploration, receipt reconstruction and standalone replay. Count
// all same-name alternatives in this section before considering their roles.
export const choiceRoles = new Set(['button', 'link', 'tab', 'checkbox', 'radio', 'switch', 'combobox',
  'textbox', 'searchbox', 'menuitem', 'menuitemradio', 'menuitemcheckbox', 'option', 'listbox', 'spinbutton', 'slider',
  'treeitem', 'gridcell', 'scrollbar']);

export function locateChoice({ name, choiceHeading }, headings, controls) {
  const same = (a, b) => a && a.toLowerCase() === b.toLowerCase();
  const matches = headings.filter(h => same(h.name, choiceHeading));
  if (matches.length !== 1) return { reason: 'choiceScope' };
  const [heading] = matches;
  const path = heading.within;
  const section = path.at(-1);
  if (!['region', 'main', 'group'].includes(section?.role) || section.name !== heading.name ||
      !Number.isInteger(heading.level) || heading.level < 1 || heading.level > 6) return { reason: 'choiceScope' };
  const options = controls.filter(c => same(c.name, name) && path.every((part, i) =>
    part.role === c.within[i]?.role && part.name === c.within[i].name));
  if (options.length !== 1) return { reason: options.length ? 'competingControl' : 'choiceScope' };
  const [item] = options;
  if (!['tab', 'radio', 'checkbox'].includes(item.role)) return { reason: 'choiceWidget' };
  return { item, choice: { heading: heading.name, level: heading.level, depth: path.length } };
}

// A matching region name does not prove that the heading labels it.
// Check the actual relationship and state on the same node used to act.
export async function prepareChoice(page, target, step, element) {
  const initial = await verifyChoice(page, target, step, false, element);
  return {
    async act() {
      if (step.input === 'check') await element.check({ timeout: 3000 });
      else if (step.input === 'click') await element.click({ timeout: 3000 });
      else throw new Error('choiceWidget');
      await verifyChoice(page, target, step, true, element, initial);
    },
    dispose: () => Promise.all([initial.dispose(), element.dispose()]),
  };
}

export async function verifyChoice(page, target, step, selected, pinned, initial) {
  const { heading, level, depth } = step.choice;
  const { role, name } = step.control;
  const limit = { timeout: 3000 };
  const title = page.getByRole('heading', { name: heading, level, exact: true });
  const section = step.scopePath.slice(0, depth).reduce((root, part) =>
    root.getByRole(part.role, { name: part.name, exact: true }), page);
  if (await section.count() !== 1 || await title.count() !== 1 ||
      !await title.isVisible() || !await target.isVisible() || !await target.isEnabled()) throw new Error('choiceScope');
  const state = role === 'tab' ? { selected } : { checked: selected };
  if (await target.and(page.getByRole(role, state)).count() !== 1) throw new Error('choiceState');
  const root = await section.elementHandle(limit);
  let label, evidence;
  try {
    label = await title.elementHandle(limit);
    evidence = await target.evaluateHandle((el, { root, label, selected, role, pinned, initial }) => {
      const unique = id => {
        if (!id || /\s/.test(id)) return;
        const items = document.querySelectorAll('#' + CSS.escape(id));
        if (items.length === 1) return items[0];
      };
      const precedes = (first, second) => !!(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING);
      if (initial && (initial.root !== root || initial.label !== label)) return false;
      if ((pinned && el !== pinned) || !root.contains(label) || !root.contains(el) ||
          !precedes(label, el) || unique(root.getAttribute('aria-labelledby')) !== label ||
          el.closest('form, [role=form], [inert], [aria-disabled=true], [aria-busy=true], a[href]') ||
          el.form || el.hasAttribute('form') || el.hasAttribute('aria-expanded') ||
          el.hasAttribute('aria-haspopup') || el.hasAttribute('popovertarget') || el.hasAttribute('commandfor')) return false;
      if ([...root.querySelectorAll('h1,h2,h3,h4,h5,h6,[role=heading]')].some(h =>
          precedes(label, h) && precedes(h, el) && h.checkVisibility())) return false;
      if (role !== 'tab') {
        if (el.localName !== 'input' || el.type !== role || el.indeterminate ||
            el.hasAttribute('aria-checked') || el.checked !== selected) return false;
        // Checking a radio must not change a selection in another section.
        if (role === 'radio' && (!el.name || (initial && initial.group !== el.name) ||
            [...document.querySelectorAll('input[type=radio]')].some(r => r.name === el.name && !r.form && !root.contains(r)))) return false;
        return { root, label, group: el.name };
      }
      const list = el.closest('[role=tablist]');
      const panel = unique(el.getAttribute('aria-controls'));
      if (el.localName !== 'button' || el.type !== 'button' || el.ariaSelected !== String(selected) ||
          !list || !root.contains(list) || !panel || !root.contains(panel) || panel.role !== 'tabpanel' ||
          unique(panel.getAttribute('aria-labelledby')) !== el || list.contains(panel)) return false;
      const active = list.querySelectorAll('[role=tab][aria-selected=true]');
      if ((initial && (initial.panel !== panel || initial.list !== list)) ||
          active.length !== 1 || (active[0] === el) !== selected ||
          panel.checkVisibility({ visibilityProperty: true, opacityProperty: true }) !== selected) return false;
      return { root, label, panel, list };
    }, { root, label, selected, role, pinned, initial }, limit);
    if (!await evidence.evaluate(value => Boolean(value))) throw new Error('choiceScope');
    if (role === 'tab') {
      const panel = section.getByRole('tabpanel', { name, exact: true });
      if (await panel.count() !== Number(selected) || (selected && (!await panel.isVisible() ||
          !await panel.evaluate((node, proof) => node === proof.panel, evidence, limit)))) throw new Error('choiceState');
    }
    if (!selected) {
      const pin = evidence;
      evidence = undefined;
      return pin;
    }
  } finally {
    await evidence?.dispose();
    await label?.dispose();
    await root.dispose();
  }
}
