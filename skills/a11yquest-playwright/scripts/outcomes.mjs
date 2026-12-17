// Embedded only in local scripts with these checks. Keep the shared predicates
// independent of the workspace. Never return the DOM, body text or field data.
export async function pinEffect(page, step, byRole) {
  const scope = step.within ? byRole(page, step.within) : page;
  if (step.check === 'reveal') return byRole(scope, step.control).evaluateHandle(button => ({
    button, panel: document.getElementById(button.getAttribute('aria-controls')),
  }), undefined, { timeout: 3000 });
  if (step.check === 'review') return scope.elementHandle({ timeout: 3000 });
}

export async function sampleEffect(page, step, byRole, after, pin) {
  const { check, effect, within } = step;
  const scope = within ? byRole(page, within) : page;
  if (page.frames().length !== 1 || await page.getByRole('dialog').or(page.getByRole('alertdialog')).count()) throw new Error();
  if (check === 'reveal') {
    const target = byRole(scope, step.control);
    return target.evaluate((el, original) => {
      const id = el.getAttribute('aria-controls');
      const panels = id && !/\s/.test(id) && document.querySelectorAll('#' + CSS.escape(id));
      if (panels?.length !== 1 || el.type !== 'button') return {};
      const panel = panels[0];
      if (original.button !== el || original.panel !== panel) return {};
      const visible = node => node.checkVisibility({ visibilityProperty: true, opacityProperty: true }) &&
        !node.closest('[aria-hidden="true"], [inert]') && node.getClientRects().length > 0;
      const result = { expanded: el.ariaExpanded, visible: visible(panel) };
      if (result.visible) {
        const headings = [...panel.querySelectorAll('h1,h2,h3,h4,h5,h6,[role=heading]')].filter(visible);
        const content = [...panel.querySelectorAll('p,li,dd,td')].filter(node =>
          visible(node) && node.innerText.trim() && !node.closest('h1,h2,h3,h4,h5,h6,[role=heading]'));
        const follows = (a, b) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
        result.titles = headings.filter((h, i) => content.some(node => follows(h, node) &&
          (!headings[i + 1] || follows(node, headings[i + 1])))).map(h => h.innerText.trim().replace(/\s+/g, ' '));
      }
      return result;
    }, pin, { timeout: 3000 });
  }
  if (after && within.role === 'form') {
    return { closed: await scope.count() === 0 && (check === 'home' || !await pin.isVisible()) };
  }
  if (await scope.count() !== 1 || !await scope.isVisible()) throw new Error();
  const fields = effect.fields ?? [{ control: step.control, value: after ? step.value : '1' }];
  for (const field of fields) {
    const target = byRole(scope, field.control);
    if (await target.count() !== 1 || !await target.isVisible() || !await target.isEnabled() ||
        await target.inputValue({ timeout: 3000 }) !== field.value) return { valuesMatch: false };
  }
  return { valuesMatch: true };
}

export function verifyEffect(step, headings, sample, after) {
  const { check, effect, within } = step;
  const require = ok => { if (!ok) throw new Error('unconfirmed'); };
  const unique = items => {
    if (items.length > 1) {
      // Only an expansion can be narrowed by naming a more specific heading.
      // Never offer an unrelated result as a selectable clarification.
      const names = check === 'reveal' && after
        ? [...new Set(items.map(item => item.name).filter(name => sample.titles?.includes(name)))] : [];
      throw Object.assign(new Error('ambiguousOutcome'), { alternatives: names });
    }
    require(items.length === 1 && items[0].name);
    return items[0].name;
  };
  const named = headings.filter(h => h.name);
  const lower = name => name.toLowerCase().trim().replace(/\s+/g, ' ');
  if (check === 'reveal') {
    const subject = lower(effect.subject);
    const matches = named.filter(h => lower(h.name) === subject || lower(h.name).endsWith(' ' + subject));
    if (!after) return require(sample.expanded === 'false' && sample.visible === false && !matches.length);
    const title = unique(matches);
    require(sample.expanded === 'true' && sample.visible && sample.titles?.includes(title));
    return title;
  }
  if (check === 'home' || check === 'review') {
    require(after ? sample.closed : sample.valuesMatch);
    if (check === 'home') {
      if (!after) return require(!named.some(h => h.name === effect.heading));
      const title = unique(headings.filter(h => h.level === 1));
      require(title === effect.heading);
      return title;
    }
    const reviews = named.filter(h => /^review\b/i.test(h.name));
    if (!after) return require(!reviews.length);
    const title = unique(reviews);
    // Match whole sample values in order. A prefix of another value or
    // the right words in unrelated content cannot establish this result.
    const values = effect.fields.map(field => RegExp.escape(field.value));
    const pattern = '^' + values.join('(?: at |, | and | · | — )') + '$';
    require(/^review[: ]/i.test(title) && new RegExp(pattern).test(title.replace(/^review[: ]+\s*/i, '')));
    return title;
  }
  require(sample.valuesMatch);
  const title = unique(named.filter(h => /\bcart\b/i.test(h.name)));
  if (!after || check === 'value') return require(/^(?:cart empty|empty cart)$/i.test(title));
  require(check === 'cart' && effect.fields.length === 1);
  const item = RegExp.escape(lower(within.name));
  require(new RegExp('^' + item + '(?:s|es)? in cart ' + effect.fields[0].value + '$').test(lower(title)));
  return title;
}

export async function replayEffect(page, step, byRole, after, pin) {
  const headings = [];
  function visit(nodes) {
    for (const node of nodes) {
      if (node.role === 'heading') headings.push(node);
      if (node.children) visit(node.children);
    }
  }
  visit(await page.ariaSnapshotJSON({ timeout: 3000 }));
  const title = verifyEffect(step, headings, await sampleEffect(page, step, byRole, after, pin), after);
  if (after && title !== step.shows?.name) throw new Error();
}
