import { hash } from 'node:crypto';

// Playwright verifies the checkbox separately. A change in count or status
// cannot identify which visible items the requested option should retain.
// Read only one explicitly linked list. Item identities live for one action.
export async function filterSample(target, step, checked) {
  const group = step.scopePath.at(-1);
  if (group?.role !== 'group' || !group.name) return;
  const read = () => target.evaluate((box, { field, option, checked }) => {
    const visible = node => node.checkVisibility({ visibilityProperty: true, opacityProperty: true }) &&
      node.getBoundingClientRect().width > 0 && node.getBoundingClientRect().height > 0 &&
      !node.closest('[inert], [aria-hidden="true" i], [aria-busy="true" i]');
    const label = node => {
      if (!node || node.childElementCount || !visible(node)) return;
      const text = node.innerText.trim().replace(/\s+/g, ' ');
      if (text.length <= 256) return text;
    };
    const id = box.getAttribute('aria-controls')?.trim();
    if (box.checked !== checked || !id || id.length > 128 || /\s/.test(id) ||
        document.querySelectorAll('#' + CSS.escape(id)).length !== 1) return;
    const list = document.getElementById(id);
    const name = list?.getAttribute('aria-label')?.trim();
    if (!name || name.length > 256 || !list.matches('ul, ol') || !visible(list) ||
        list.childElementCount > 128 || list.matches('[role], [aria-labelledby]') ||
        list.querySelector('[role], [aria-setsize], [aria-posinset], ul, ol') ||
        list.closest('[aria-owns]') || list.querySelector('[aria-owns]')) return;
    for (const owner of document.querySelectorAll('[aria-owns]')) {
      for (const ref of owner.getAttribute('aria-owns').split(/\s+/)) {
        if (list.contains(document.getElementById(ref))) return;
      }
    }
    const legend = box.closest('fieldset')?.querySelector(':scope > legend');
    if (label(legend) !== field) return;
    const rows = [];
    for (const row of list.children) {
      if (!row.matches('li')) return;
      if (getComputedStyle(row).display === 'none') continue;
      if (!visible(row)) return;
      const links = row.querySelectorAll('a[href]');
      const [link] = links;
      const title = label(link);
      if (links.length !== 1 || !title || link.origin !== location.origin || link.username || link.password ||
          link.search || link.hash || link.pathname.length > 512 || link.pathname === location.pathname) return;
      const terms = row.querySelectorAll('dt');
      if (terms.length > 32) return;
      const fields = Array.from(terms).filter(term => label(term) === field);
      const term = fields[0];
      const value = term?.nextElementSibling;
      if (fields.length !== 1 || !term.parentElement.matches('dl') || !value?.matches('dd') ||
          term.previousElementSibling?.matches('dt') || value.nextElementSibling?.matches('dd')) return;
      const text = label(value);
      if (!text || (text !== option && (text.toLowerCase().includes(option.toLowerCase()) ||
          /[,;/|]|\b(?:and|or)\b/i.test(text)))) return;
      rows.push({ path: link.pathname, title, matches: text === option });
    }
    return { id, name, rows };
  }, { field: group.name, option: step.control.name, checked }, { timeout: 3000 });

  const first = await read();
  if (!first?.rows.length || JSON.stringify(first) !== JSON.stringify(await read())) return;
  const { id, name, rows } = first;
  if (new Set(rows.map(row => row.path)).size !== rows.length) return;
  const matches = new Set(rows.filter(row => row.matches).map(row => JSON.stringify([row.path, row.title])));
  return { list: hash('sha256', JSON.stringify([id, name])), matches, count: rows.length };
}

export async function filterBaseline(target, step) {
  const before = await filterSample(target, step, false);
  if (before?.matches.size && before.matches.size < before.count) return before;
}

export async function filterResult(target, step, before) {
  if (!before) return null;
  const after = await filterSample(target, step, true);
  if (after?.list !== before.list) return null;
  return { list: before.list, total: before.count, expected: before.matches.size, visible: after.count,
    retained: before.matches.intersection(after.matches).size };
}

// Retain the comparison in the private receipt. Only a verified list binding
// can enter a plan. Every replay computes its own expected set and counts.
export function verifiedFilter(result) {
  if (!result) return null;
  const { list, total, expected, visible, retained } = result;
  if (typeof list !== 'string' || !/^[a-f0-9]{64}$/.test(list) ||
      ![total, expected, visible, retained].every(n => Number.isInteger(n) && n >= 0 && n <= 128) ||
      !expected || expected >= total || retained > Math.min(expected, visible)) throw new Error();
  return retained === expected && visible === expected ? list : null;
}
