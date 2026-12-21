import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { fields, lines, text } from '../skills/a11yquest-interview/scripts/route.mjs';
import { screen } from '../skills/a11yquest-interview/scripts/share.mjs';
import { observedContainers } from '../skills/a11yquest-playwright/scripts/discovered.mjs';
import { publicAddress } from '../skills/a11yquest-playwright/scripts/public-guest.mjs';
import { choiceRoles } from '../skills/a11yquest-playwright/scripts/heading-choice.mjs';
import { matchesName } from './intent.mjs';

const methods = new Map([['link', 'click'], ['button', 'click'], ['searchbox', 'fill'], ['textbox', 'fill'],
  ['combobox', 'selectOption'], ['checkbox', 'check'], ['radio', 'check']]);
const roles = new Set([...methods.keys(), 'switch', 'tab', 'menuitem', 'listbox', 'spinbutton', 'slider']);
const containers = new Set(observedContainers);
export const byRole = (root, { role, name }) => root.getByRole(role, { name, exact: true });
const evidenceLimit = 128;
const observed = value => ({ state: 'observed', value });
const noReader = { state: 'notApplicable', reason: 'Browser only' };

function label(text = '') {
  if (text.length > 256) return null;
  try { screen(text); return text; } catch { return null; }
}

// Executed in the page. Never return arbitrary field contents, markup or
// event handlers. A method describes the control, not permission to use it.
function details(elements, { samples, exclude }) {
  return elements.filter(el => !exclude.includes(el)).map(el => {
    const state = { focused: el.matches(':focus'), disabled: el.matches(':disabled') ||
      !!el.closest('[aria-disabled="true" i], [inert]'), method: null };
    if (el.hasAttribute('aria-expanded')) state.expanded = el.ariaExpanded === 'true';
    if (el.hasAttribute('aria-pressed')) state.pressed = el.ariaPressed === 'mixed' ? 'mixed' : el.ariaPressed === 'true';
    if (el.matches('a[href]')) {
      const image = el.querySelector('img, svg, [role=img]');
      const text = el.innerText?.trim();
      state.presentation = image ? (text ? 'mixed' : 'image') : (text ? 'text' : 'other');
      state.destination = el.href;
      if (!el.hasAttribute('download') && !el.hasAttribute('ping') && (!el.target || el.target === '_self')) {
        state.method = 'click';
      }
    } else if (el.matches('button, input[type=button]') && (!el.form || el.type === 'button')) {
      state.method = 'click';
      if (el.role === 'tab' && ['true', 'false'].includes(el.ariaSelected)) state.selected = el.ariaSelected === 'true';
    } else if (el.matches('select') && !el.multiple) {
      const option = el.selectedOptions[0];
      if (option) {
        state.method = 'selectOption';
        state.value = option.label;
        state.optionValue = option.value === option.label || samples.includes(option.value) ? option.value : null;
      }
    } else if (el.matches('textarea, input') && ['textarea', 'text', 'search'].includes(el.type) &&
        !el.readOnly && (!el.value || samples.includes(el.value))) {
      state.method = 'fill';
      state.value = el.value;
    } else if (el.matches('input[type=checkbox], input[type=radio]')) {
      state.method = 'check';
      state.checked = el.indeterminate ? 'mixed' : el.checked;
    }
    return state;
  });
}

function candidate(identity, detail, origin, choices) {
  const item = { ...identity, ...detail };
  if (item.role === 'link' || 'destination' in item) {
    try {
      const url = new URL(item.destination);
      if (item.role !== 'link' || !['https:', 'http:'].includes(url.protocol) || url.origin !== origin ||
          url.username || url.password || url.search || url.hash) throw new Error();
      if (url.protocol === 'https:') publicAddress(url.href);
      screen(url.href);
    } catch {
      item.destination = null;
      item.method = null;
    }
  }
  if (item.method === 'selectOption') {
    item.value = label(item.value);
    if (item.optionValue !== null) item.optionValue = label(item.optionValue);
    if (item.value === null || item.optionValue === null) item.method = null;
  }
  const method = choices && item.role === 'tab' ? 'click' : methods.get(item.role);
  if (method !== item.method) item.method = null;
  return item;
}

// A page-level role locator also sees controls inside named sections.
// Subtract those exact elements for this read only, even if the links have
// identical names and destinations. Never retain a handle for dispatch.
async function matchesInScope(root, item, groups, samples) {
  const locate = control => byRole(control.within.reduce(byRole, root), control).filter({ visible: true });
  let nested;
  for (const { item: other } of groups.values()) {
    if (item.role !== other.role || item.name !== other.name || other.within.length <= item.within.length ||
        !isDeepStrictEqual(other.within.slice(0, item.within.length), item.within)) continue;
    nested = nested ? nested.or(locate(other)) : locate(other);
  }
  const exclude = nested ? await nested.elementHandles() : [];
  try {
    return await locate(item).evaluateAll(details, { samples, exclude });
  } finally {
    await Promise.all(exclude.map(el => el.dispose()));
  }
}

// Group by semantic identity. Never project the snapshot's text fragments,
// placeholders or field contents into the private observation.
function indexTree(tree, target, heading, requested, choices) {
  const headings = [];
  const groups = new Map();
  let size = 0;
  function relevant(node, within) {
    if (requested) return node.name && requested.some(name => matchesName(node.name, name, node.role === 'link'));
    if (!target) return !heading;
    if (target.role !== node.role || (target.name && target.name !== node.name)) return false;
    return !target.within || within.some(s => isDeepStrictEqual(s, target.within));
  }
  function collect(nodes, within) {
    for (const node of nodes) {
      if (size + headings.length > evidenceLimit) return;
      if (typeof node === 'string') continue;
      const { role } = node;
      if (role === 'heading' && (heading ? node.name === heading : !target || node.level === 1)) {
        headings.push({ role, name: label(node.name), level: node.level, within });
      }
      if ((choices ? choiceRoles : roles).has(role) && relevant(node, within)) {
        const item = { role, name: label(node.name), within };
        const key = JSON.stringify(item);
        if (!groups.has(key)) groups.set(key, { item, count: 0 });
        groups.get(key).count++;
        size++;
      }
      if (node.children) collect(node.children, containers.has(role) ? [...within, { role, name: label(node.name) }] : within);
    }
  }
  collect(tree, []);
  if (size + headings.length > evidenceLimit ||
      headings.some(h => h.name === null || h.within.some(s => s.name === null))) return;
  return { headings, groups };
}

// Item names identify replay scopes, never the list itself. Intersect the
// actual parents and keep the browser node only for this guest session.
async function sameList(page, edit, from, item, groups) {
  const { prior } = edit;
  const next = item.within.at(-1);
  if (next?.role !== 'listitem' || !next.name || next.name === prior.within.name ||
      item.disabled || item.method !== 'click' || item.presentation !== prior.presentation ||
      !item.destination || item.destination === prior.url) return false;
  const original = [...groups.values()].filter(({ item }) =>
    item.role === 'link' && item.name === prior.control.name);
  if (original.length !== 1 || original[0].count !== 1 ||
      !isDeepStrictEqual(original[0].item.within.at(-1), prior.within)) return false;

  const to = byRole(page, next);
  if (await to.count() !== 1 || !await to.isVisible()) return false;
  const list = from.locator('..').and(to.locator('..')).and(page.getByRole('list'));
  if (await list.count() !== 1 || !await list.isVisible()) return false;
  const nested = byRole(from.getByRole('list'), prior.control).or(byRole(to.getByRole('list'), item));
  if (await nested.count()) return false;
  const source = byRole(from, prior.control);
  const links = await source.evaluateAll(details, { samples: [], exclude: [] });
  const [old] = links;
  if (links.length !== 1 || old.disabled || old.method !== prior.input ||
      old.destination !== prior.url || old.presentation !== prior.presentation ||
      !await source.isVisible() || await byRole(to, item).count() !== 1) return false;
  edit.list ??= await list.elementHandle({ timeout: 3000 });
  return list.evaluate((node, reviewed) => {
    if (node !== reviewed) return false;
    // ARIA ownership can override DOM ancestry without changing role locators.
    for (const owner of document.querySelectorAll('[aria-owns]')) {
      for (const id of owner.getAttribute('aria-owns').split(/\s+/)) {
        if (node.contains(document.getElementById(id))) return false;
      }
    }
    return true;
  }, edit.list, { timeout: 3000 });
}

async function inspect(page, { target, heading, linkName, requested, choices }, samples, signal, listEdit) {
  const url = page.url();
  const origin = new URL(url).origin;
  const dialogs = page.getByRole('dialog').or(page.getByRole('alertdialog')).filter({ visible: true });
  const count = await dialogs.count();
  const scope = { role: count ? 'unresolved' : 'page' };
  const controls = [];
  const state = { url, origin, scope, headings: [], controls };
  if (count > 1 || page.frames().length !== 1) return { state, status: 'unsupported' };
  const root = count ? dialogs : page;
  const tree = await root.ariaSnapshotJSON({ timeout: 3000, signal });
  if (count) {
    const [dialog] = tree;
    if (!['dialog', 'alertdialog'].includes(dialog?.role)) {
      return { state, status: 'unstable', causes: ['dialogSnapshot'] };
    }
    Object.assign(scope, { role: dialog.role, name: label(dialog.name) });
    if (!scope.name) return { state, status: 'unsupported' };
  }
  const index = indexTree(tree, target, heading, requested, choices);
  if (!index) return { state, status: 'unsupported' };
  const { headings, groups } = index;
  state.headings = headings;

  const causes = new Set();
  for (const { item, count } of groups.values()) {
    signal?.throwIfAborted();
    // Keep the full index for the evidence limit, headings and nested
    // scopes. Narrow only the native lookups, never by URL or method.
    if (linkName && (item.role !== 'link' || !item.name || !matchesName(item.name, linkName, true))) continue;
    if (!item.name || item.within.some(s => s.name === null)) {
      for (let i = 0; i < count; i++) controls.push({ ...item, method: null });
      continue;
    }
    const matches = await matchesInScope(root, item, groups, samples);
    if (matches.length !== count) {
      causes.add('controlCount');
      continue;
    }
    for (const detail of matches) {
      const control = candidate(item, detail, origin, choices);
      if (target?.destination && target.destination !== control.destination) continue;
      if (target?.presentation && target.presentation !== control.presentation) continue;
      controls.push(control);
    }
  }
  if (listEdit && !count && url === listEdit.start) {
    // A duplicate could otherwise impersonate an unchanged item by name.
    const from = byRole(page, listEdit.prior.within);
    if (await from.count() !== 1 || !await from.isVisible()) return { state, status: 'unsupported' };
    const matches = controls.filter(item => item.role === 'link' && item.name &&
      matchesName(item.name, listEdit.name, true));
    if (matches.length === 1 && await sameList(page, listEdit, from, matches[0], groups)) {
      matches[0].sameListAs = listEdit.prior.within;
    }
  }
  const tag = await page.evaluate(() => document.activeElement?.localName);
  const focus = { tag: ['body', 'html', 'a', 'button', 'select', 'input', 'textarea', 'dialog'].includes(tag) ? tag : 'other' };
  const active = controls.findIndex(item => item.focused);
  for (const item of controls) delete item.focused;
  if (page.url() !== url) causes.add('url');
  if (await dialogs.count() !== count) causes.add('dialogCount');
  if (causes.size) return { state, status: 'unstable', causes: [...causes], focus, active };
  let status = 'observed';
  if (target && !roles.has(target.role)) status = 'unsupported';
  else if ((heading && headings.length > 1) || (target && controls.length > 1)) status = 'ambiguous';
  else if ((heading && !headings.length) || (target && !controls.length)) status = 'missing';
  else if (target && (!controls[0].method || controls[0].disabled)) status = 'unsupported';
  else if (target || heading) status = 'matched';
  return { state, status, focus, active };
}

// A confirmation read must agree on the relevant evidence. Waiting is
// optional and only for an explicit, initially absent role or heading.
export async function observe(page, { visit, target, heading, linkName, requested, choices, omitListTitles, samples = [], waitMs = 0, signal, listEdit }) {
  const start = performance.now();
  const id = randomUUID();
  text(visit);
  lines(samples);
  if (linkName !== undefined) {
    text(linkName);
    if (target || heading) throw new Error('Link discovery requires all candidate links and headings.');
  }
  if (heading !== undefined) text(heading);
  if (target !== undefined) {
    fields(target, ['role', 'name', 'within', 'presentation', 'destination']);
    text(target.role);
    if (target.within !== undefined) {
      fields(target.within, ['role', 'name']);
      text(target.within.role);
      text(target.within.name);
    }
    for (const key of ['name', 'presentation', 'destination']) if (key in target) text(target[key]);
  }
  const question = structuredClone({ target, heading, linkName, ...(requested && { requested }), ...(choices && { choices }), ...(omitListTitles && { omitListTitles }) });
  screen([question, samples]);
  const reasons = ['inspect'];
  const read = () => inspect(page, question, samples, signal, listEdit);
  signal?.throwIfAborted();
  let current = await read();
  const expected = heading && !current.state.headings.length ? { role: 'heading', name: heading } : target;
  if (current.status === 'missing' && waitMs > 0 && expected?.name) {
    const root = current.state.scope.role === 'page' ? page : byRole(page, current.state.scope);
    const within = expected.within ? byRole(root, expected.within) : root;
    try {
      await byRole(within, expected).waitFor({ state: 'visible', timeout: Math.min(waitMs, 3000), signal });
    } catch {
      // Timeout or a strict-mode ambiguity is not evidence. Recount below.
      signal?.throwIfAborted();
    }
    reasons.push('missing');
    current = await read();
  }
  if (current.status !== 'unstable') {
    reasons.push('confirm');
    const check = await read();
    if (current.status !== check.status || !isDeepStrictEqual(current.state, check.state)) {
      // Keep the first evidence. Only fixed categories from the failing
      // read belong in the private diagnostic, never the changed values.
      current.causes = check.causes ?? ['url', 'origin', 'scope', 'headings', 'controls']
        .filter(key => !isDeepStrictEqual(current.state[key], check.state[key]));
      if (!current.causes.length) current.causes.push('status');
      current.status = 'unstable';
    } else {
      current = check;
    }
  }
  signal?.throwIfAborted();
  const { state, status, focus, active } = current;
  // Compare complete headings above, then discard item titles and named
  // ancestors. Preserve levels and multiplicity so a duplicate main heading
  // cannot become a unique destination by redaction.
  if (omitListTitles) state.headings = state.headings.map(h => h.within.some(s => s.role === 'listitem')
    ? { role: h.role, level: h.level, name: null, within: [] } : h);
  state.controls.forEach((item, index) => { item.ref = id + '/' + (index + 1); });
  if (active >= 0) focus.ref = state.controls[active].ref;
  return { id, visit, at: new Date().toISOString(), source: 'Playwright', question, status,
    elapsedMs: Math.round(performance.now() - start), reads: reasons.length, reasons,
    ...(current.causes && { instability: { read: reasons.length, causes: current.causes } }),
    browserState: observed(state), domFocus: focus ? observed(focus) : { state: 'missing', reason: 'Unresolved scope' },
    readerPosition: noReader, readerOutput: noReader };
}

export async function recheck(page, previous, { visit = previous.visit, samples, signal, prerequisite } = {}) {
  const current = await observe(page, { visit, ...previous.question, samples, signal });
  const before = previous.browserState.value;
  const after = current.browserState.value;
  const reasons = [];
  if (prerequisite && !prerequisite.reuse?.valid) reasons.push('prerequisite');
  if (previous.reuse?.valid === false) reasons.push('invalidated');
  if (previous.status !== 'matched') reasons.push('unresolved');
  if (current.status !== 'matched') reasons.push(current.status);
  for (const key of ['origin', 'url', 'scope', 'headings']) {
    if (!isDeepStrictEqual(before[key], after[key])) reasons.push(key);
  }
  if (before.controls.length !== after.controls.length) reasons.push('count');
  if (before.controls.length === 1 && after.controls.length === 1) {
    const [a] = before.controls;
    const [b] = after.controls;
    for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
      if (key !== 'ref' && !isDeepStrictEqual(a[key], b[key])) reasons.push(key);
    }
  }
  current.reuse = { previous: previous.id, valid: !reasons.length, reasons };
  return current;
}
