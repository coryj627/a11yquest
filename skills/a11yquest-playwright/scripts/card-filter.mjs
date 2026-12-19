import { hash } from 'node:crypto';

// Experimental evidence for repeated cards with visible "Field: value" text.
// Only the host assigns references. A page, model or author cannot supply a
// selector. Row text and identifiers never leave this comparison for review.
export async function cardSample(target, step, checked) {
  const group = step.scopePath.at(-1);
  if (group?.role !== 'group' || !group.name || step.input !== 'check') return;
  const read = () => target.evaluate((box, { name, checked }) => {
    const visible = el => el?.checkVisibility({ visibilityProperty: true, opacityProperty: true }) &&
      el.getBoundingClientRect().width > 0 && el.getBoundingClientRect().height > 0 &&
      !el.closest('[inert], [aria-hidden="true" i], [aria-busy="true" i]');
    const label = el => {
      if (!visible(el) || el.childElementCount || el.matches('[aria-label], [aria-labelledby], [role]')) return;
      const text = el.innerText.trim().replace(/\s+/g, ' ');
      if (text && text.length <= 128) return text;
    };
    const main = box.closest('main');
    const group = box.closest('fieldset');
    if (!main || document.querySelector('[aria-owns]') || main.querySelector('[aria-setsize], [aria-posinset]') ||
        document.querySelectorAll('h1').length !== 1 || main.childElementCount > 8 ||
        document.querySelectorAll('main').length !== 1 || box.hasAttribute('aria-controls') ||
        box.checked !== checked || label(group?.querySelector(':scope > legend')) !== name) return;
    const [title, ...blocks] = main.children;
    const heading = label(title);
    if (!heading || !title.matches('h1') || group?.parentElement !== main) return;
    const regions = [];
    const paths = new Set();
    for (const block of blocks) {
      if (block === group) continue;
      if (!block.matches('div') || !visible(block) || block.childElementCount > 65 || regions.length >= 6) return;
      const [h, ...cards] = block.children;
      const region = label(h);
      if (!region || !h.matches('h2') || regions.some(r => r.region === region)) return;
      const rows = [];
      for (const card of cards) {
        if (!card.matches('div')) return;
        if (getComputedStyle(card).display === 'none') continue;
        if (!visible(card) || card.childElementCount < 2 || card.childElementCount > 9) return;
        const [link, ...lines] = card.children;
        const title = label(link);
        if (!title || !link.matches('a[href]') || link.protocol !== 'https:' || link.origin !== location.origin || link.username ||
            link.password || link.search || link.hash || link.pathname.length > 512 ||
            link.pathname === location.pathname || paths.has(link.pathname)) return;
        paths.add(link.pathname);
        const fields = [];
        for (const line of lines) {
          const parts = label(line)?.split(': ');
          if (!line.matches('p') || parts?.length !== 2) return;
          const [field, value] = parts;
          if (!field || !value || field.includes(':') || fields.some(f => f.field === field)) return;
          fields.push({ field, value });
        }
        rows.push({ path: link.pathname, title, fields });
      }
      if (!rows.length) return;
      regions.push({ region, rows });
    }
    if (regions.length) return { heading, regions };
  }, { name: group.name, checked }, { timeout: 3000 });
  const view = await read();
  if (!view || JSON.stringify(view) !== JSON.stringify(await read())) return;
  return view;
}

// Keep the short, screened inventory separate from the comparison. Each
// field must occur once per visible row. A partial match is never a value.
export function cardInventory(view, option) {
  return view.regions.map(({ region, rows }, index) => {
    const attributes = [];
    for (const { field } of rows[0].fields) {
      const values = rows.map(row => row.fields.find(item => item.field === field)?.value);
      if (values.some(value => !value || (value !== option &&
          (value.toLowerCase().includes(option.toLowerCase()) || /[,;/|]|\b(?:and|or)\b/i.test(value))))) continue;
      const matches = values.filter(value => value === option).length;
      attributes.push({ ref: 'a' + (attributes.length + 1), field, matches });
    }
    return { ref: 'r' + (index + 1), region, count: rows.length, attributes };
  });
}

// Refuse an ambiguous explanation even if the model is confident. Derive
// identities in memory for this visit only. Never pin a product catalogue.
export function cardBinding({ heading, region, field }) {
  return hash('sha256', JSON.stringify(['cards', heading, region, field]));
}

export async function cardBaseline(target, step, trial) {
  const view = await cardSample(target, step, false);
  if (!view) return;
  const option = step.control.name;
  const inventory = cardInventory(view, option);
  const { region, field } = trial ?? step.cardFilter;
  if (trial) {
    const { source } = trial;
    if (source.heading !== view.heading || source.group !== step.scopePath.at(-1).name ||
        source.option !== option || JSON.stringify(source.regions) !== JSON.stringify(inventory)) return;
  } else if (step.cardFilter.heading !== view.heading) return;
  const areas = inventory.filter(area => area.attributes.some(item =>
    item.field === field && item.matches > 0 && item.matches < area.count));
  if (areas.length !== 1 || areas[0].region !== region) return;
  const { rows } = view.regions.find(area => area.region === region);
  const matches = name => new Set(rows.filter(row => row.fields.some(f => f.field === name && f.value === option))
    .map(row => row.path));
  const expected = matches(field);
  if (areas[0].attributes.some(item => item.field !== field && item.matches === expected.size &&
      expected.isSubsetOf(matches(item.field)))) return;
  const cardFilter = { heading: view.heading, region, field };
  return { view, expected, cardFilter, list: cardBinding(cardFilter) };
}

export async function cardResult(target, step, before) {
  const after = await cardSample(target, step, true);
  if (!after || before.view.heading !== after.heading || before.view.regions.length !== after.regions.length) return null;
  let result;
  for (const { region, rows } of before.view.regions) {
    const now = after.regions.find(area => area.region === region);
    if (!now) return null;
    const selected = region === before.cardFilter.region;
    if (!selected && rows.length !== now.rows.length) return null;
    const original = new Map(rows.map(row => [row.path, JSON.stringify(row)]));
    // Reject relabelling, substituted links and simultaneous changes in a
    // competing region, even if the final totals happen to agree.
    if (now.rows.some(row => original.get(row.path) !== JSON.stringify(row))) return null;
    if (selected) {
      const retained = now.rows.filter(row => before.expected.has(row.path)).length;
      result = { list: before.list, total: rows.length, expected: before.expected.size,
        visible: now.rows.length, retained };
    }
  }
  return result;
}
