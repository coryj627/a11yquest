import { isDeepStrictEqual } from 'node:util';
import { byRole, observe } from './observations.mjs';
import { confirmsHeading, identity } from './intent.mjs';

const timeout = 3000;
function locate(page, step) {
  const target = byRole(step.within ? byRole(page, step.within) : page, step.control);
  // A cover and title can have the very same accessible name and URL.
  const image = page.locator('img, svg, [role=img]');
  if (step.presentation === 'image') return target.filter({ has: image });
  if (step.presentation === 'text') return target.filter({ hasNot: image });
  return target;
}
const heading = state => state.headings.filter(h => h.level === 1);

function requireEvidence(condition) {
  if (!condition) throw new Error('Unconfirmed interaction');
}

async function verifyValue(page, step) {
  const target = locate(page, step);
  requireEvidence(await target.count() === 1 && await target.isVisible() && await target.isEnabled());
  requireEvidence(await target.inputValue({ timeout }) === step.value);
  if (step.input === 'selectOption') {
    const option = target.getByRole('option', { name: step.value, exact: true });
    requireEvidence(await option.count() === 1 && await option.evaluate(el => el.selected, undefined, { timeout }));
  }
}

// Bind the final live check to one element. A locator that re-resolves
// after replacement must not silently dispatch to the new control.
export async function dispatch({ page, guard }, step, previous, signal, record) {
  if (previous?.value !== undefined) await verifyValue(page, previous);
  if (step.shows) requireEvidence(await byRole(page, step.shows).count() === 0);
  if (step.hides) requireEvidence(await byRole(page, step.hides).isVisible());
  const target = locate(page, step);
  requireEvidence(await target.count() === 1);
  const element = await target.elementHandle({ timeout });
  try {
    requireEvidence(await element.isVisible() && await element.isEnabled());
    if (step.input === 'selectOption') {
      const option = target.getByRole('option', { name: step.value, exact: true });
      requireEvidence(await option.count() === 1 && await option.isEnabled());
      requireEvidence(await option.evaluate((el, value) =>
        el.label === value && el.value === value && !el.selected, step.value, { timeout }));
    }
    requireEvidence(await element.evaluate((el, action) => {
      if (action.input === 'fill') return ['search', 'text', 'textarea'].includes(el.type) && !el.readOnly && el.value === '';
      if (action.input === 'selectOption') return el.localName === 'select' && !el.multiple;
      if (action.control.role === 'button') return el.type === 'button';
      return el.localName === 'a' && el.href === action.url && !el.hasAttribute('download') &&
        !el.hasAttribute('ping') && (!el.target || el.target === '_self');
    }, step));
    signal.throwIfAborted();
    guard.confirm();
    if (step.url) guard.arm(step.url);
    record('dispatch');
    if (step.input === 'fill') await element.fill(step.value, { timeout });
    else if (step.input === 'selectOption') await element.selectOption({ label: step.value }, { timeout });
    else await element.click({ timeout });
    record('sent');
  } finally { await element.dispose(); }
}

export async function verifyTransition({ page, guard }, step, options) {
  if (step.url) await page.waitForURL(url => url.href === step.url, { timeout });
  if (step.check === 'results' || step.check === 'destination') {
    await page.getByRole('heading', { level: 1 }).waitFor({ state: 'visible', timeout });
  } else if (step.shows) {
    await byRole(page, step.shows).waitFor({ state: 'visible', timeout });
  } else if (step.hides) {
    await byRole(page, step.hides).waitFor({ state: 'hidden', timeout });
  } else {
    await verifyValue(page, step);
  }
  guard.confirm();
  const after = await observe(page, options);
  guard.confirm();
  return after;
}

export function confirmedStep(before, after, step, intent, parent) {
  requireEvidence(after.status === 'observed');
  const start = before.browserState.value;
  const state = after.browserState.value;
  requireEvidence(start.origin === state.origin);
  if (step.check === 'results' || step.check === 'destination') {
    const headings = heading(state);
    requireEvidence(state.scope.role === 'page' && headings.length === 1 && headings[0].name &&
      confirmsHeading(headings[0].name, intent, step));
    if (step.url) requireEvidence(step.url === state.url && state.url !== start.url);
    else requireEvidence(state.url !== start.url && !start.headings.some(h => h.name === headings[0].name));
    return { ...step, url: state.url, shows: identity(headings[0]) };
  }
  requireEvidence(state.url === start.url);
  if (step.check === 'dialog') {
    requireEvidence(start.scope.role === 'page' && isDeepStrictEqual(state.scope, step.shows));
  } else if (step.check === 'closure') {
    requireEvidence(isDeepStrictEqual(start.scope, step.hides) && state.scope.role === 'page' &&
      parent?.url === state.url && heading(parent).length === 1 && isDeepStrictEqual(heading(parent), heading(state)));
  } else {
    const matches = state.controls.filter(c => isDeepStrictEqual(identity(c), step.control));
    requireEvidence(isDeepStrictEqual(start.scope, state.scope) && matches.length === 1);
    const [current] = matches;
    if (step.check === 'value') requireEvidence(current.value === step.value && current.method === step.input);
    else requireEvidence(current.expanded && state.controls.some(item =>
      item.within.some(s => isDeepStrictEqual(s, step.shows))));
  }
  return step;
}
