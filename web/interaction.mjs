import { hash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { screen } from '../skills/a11yquest-interview/scripts/share.mjs';
import { sampleEffect, verifyEffect } from '../skills/a11yquest-playwright/scripts/outcomes.mjs';
import { cardSample, cardInventory, cardBaseline, cardBinding, cardResult } from '../skills/a11yquest-playwright/scripts/card-filter.mjs';
import { filterBaseline, filterResult, verifiedFilter } from '../skills/a11yquest-playwright/scripts/filter-evidence.mjs';
import { locateChoice } from '../skills/a11yquest-playwright/scripts/heading-choice.mjs';
import { byRole, observe } from './observations.mjs';
import { confirmsHeading, identity } from './intent.mjs';
import { interactiveTarget, prepareInteractive, verifyInteractive } from '../skills/a11yquest-playwright/scripts/interactive-actions.mjs';
import { discoveredTarget, observedContainers, prepareAction, soleHeadingMatches } from '../skills/a11yquest-playwright/scripts/discovered.mjs';

const timeout = 3000;
function locate(page, step) {
  return discoveredTarget(page, step.within ? byRole(page, step.within) : page, step, byRole);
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

export async function observeEffect(page, step, observation, after, pin) {
  if (!step.effect) return;
  const sample = await sampleEffect(page, step, byRole, after, pin);
  // A heading can have a different accessible name from its DOM text.
  // Keep only names already present in the bounded, screened observation.
  if (sample.titles) {
    const names = new Set(observation.browserState.value.headings.map(h => h.name));
    sample.titles = [...new Set(sample.titles.filter(title => names.has(title)))];
  }
  screen(sample);
  observation.effect = sample;
}

// Keep a local fingerprint of the full sample across the decision and
// provider wait. Equal counts alone would miss a replaced or renamed row.
export async function filterEvidence(page, step, brief) {
  const target = await interactiveTarget(page, step, byRole, observedContainers);
  const view = await cardSample(target, step, false);
  if (!view) return;
  const option = step.control.name;
  const regions = cardInventory(view, option);
  if (!regions.some(area => area.attributes.some(a => a.matches && a.matches < area.count))) return;
  const source = { brief, heading: view.heading, group: step.scopePath.at(-1).name, option, regions };
  return { source, digest: hash('sha256', JSON.stringify(view)) };
}

// Bind the final live check to one element. A locator that re-resolves
// after replacement must not silently dispatch to the new control.
export async function dispatch({ page, guard, menu }, step, previous, signal, record, before, intent, trial) {
  if (step.effect) verifyEffect(step, before.browserState.value.headings, before.effect, false);
  if (previous?.value !== undefined) await verifyValue(page, previous);
  if (step.shows) requireEvidence(await byRole(page, step.shows).count() === 0);
  if (step.hides) requireEvidence(await byRole(page, step.hides).isVisible());
  const target = step.scopePath && await interactiveTarget(page, step, byRole, observedContainers);
  const baseline = trial ? await cardBaseline(target, step, trial) :
    target && !step.choice && step.input === 'check' ? await filterBaseline(target, step) : undefined;
  if (trial?.digest && (!baseline || trial.digest !== hash('sha256', JSON.stringify(baseline.view)))) {
    throw new Error('changed');
  }
  if (baseline?.cardFilter) screen(baseline.cardFilter);
  if (intent.requireFilter && !baseline) throw new Error('filterMissing');
  const action = target
    ? await prepareInteractive(page, target, step)
    : await prepareAction(page, locate(page, step), step);
  try {
    if (menu) await menu.before(step, target);
    signal.throwIfAborted();
    guard.confirm();
    if (step.protectedAnchor) await guard.protectLink(action.element);
    if (step.url) guard.arm(step.url);
    record('dispatch');
    await action.act();
    record('sent');
    return baseline;
  } finally { await action.dispose(); }
}

export async function verifyTransition({ page, guard, menu }, step, options, pin, transition, soleHeading, baseline) {
  if (step.url) {
    transition.stage = 'url';
    await page.waitForURL(url => url.href === step.url, { timeout });
  }
  transition.stage = 'effect';
  if (step.scopePath && !step.url) {
    await verifyInteractive(page, step, byRole, observedContainers);
    if (menu && ['focus', 'hover'].includes(step.input)) {
      transition.stage = 'menu';
      guard.confirm();
      await menu.wait(transition);
    }
  } else if (step.check === 'reveal') {
    await locate(page, step).and(page.locator('[aria-expanded=true]')).waitFor({ state: 'visible', timeout });
  } else if (step.check === 'review') {
    await byRole(page, step.within).waitFor({ state: 'hidden', timeout });
    transition.stage = 'heading';
    await page.getByRole('heading', { name: /^review\b/i }).first().waitFor({ state: 'visible', timeout });
  } else if (step.check === 'cart') {
    transition.stage = 'heading';
    await page.getByRole('heading', { name: /\bcart\b.*\d/i }).first().waitFor({ state: 'visible', timeout });
  } else if (step.check === 'home' || step.check === 'results' || step.check === 'destination') {
    transition.stage = 'heading';
    const main = page.getByRole('heading', { level: 1 });
    const required = soleHeading && await main.count() === 0 ? page.getByRole('heading') : main;
    await required.waitFor({ state: 'visible', timeout });
  } else if (step.shows) {
    await byRole(page, step.shows).waitFor({ state: 'visible', timeout });
  } else if (step.hides) {
    await byRole(page, step.hides).waitFor({ state: 'hidden', timeout });
  } else {
    await verifyValue(page, step);
  }
  transition.stage = 'guard';
  guard.confirm();
  transition.stage = 'observation';
  const after = await observe(page, options);
  await observeEffect(page, step, after, true, pin);
  if (step.scopePath && !step.url) {
    if (!step.choice && step.input === 'check') {
      const compare = baseline?.cardFilter ? cardResult : filterResult;
      after.filter = baseline
        ? await compare(await interactiveTarget(page, step, byRole, observedContainers), step, baseline)
        : null;
      if (baseline?.cardFilter) after.cardFilter = baseline.cardFilter;
    }
    const proof = await verifyInteractive(page, step, byRole, observedContainers);
    if (step.check === 'dialog') after.modal = proof;
    if (step.sealedPanel) after.panelDigest = proof;
    after.verified = step.input;
  }
  if (soleHeading && after.status === 'observed' && !heading(after.browserState.value).length) {
    transition.stage = 'confirmation';
    const [candidate] = after.browserState.value.headings;
    after.soleHeadingVerified = await soleHeadingMatches(page, step.control.name, candidate?.level);
  }
  transition.stage = 'guard';
  guard.confirm();
  return after;
}

export function confirmedStep(before, after, step, intent, parent, soleHeading) {
  requireEvidence(after.status === 'observed');
  const start = before.browserState.value;
  const state = after.browserState.value;
  requireEvidence(start.origin === state.origin);
  if (step.effect) {
    requireEvidence(start.scope.role === 'page' && state.scope.role === 'page' && state.url === (step.url ?? start.url));
    for (const { within, control, value } of step.effect.fields ?? []) {
      const matches = start.controls.filter(item => isDeepStrictEqual(identity(item), control) &&
        item.within.some(part => isDeepStrictEqual(part, within)));
      requireEvidence(matches.length === 1 && !matches[0].disabled && matches[0].value === value &&
        (control.role === 'combobox' ? matches[0].method === 'selectOption' && matches[0].optionValue === value
          : matches[0].method === 'fill'));
    }
    verifyEffect(step, start.headings, before.effect, false);
    const name = verifyEffect(step, state.headings, after.effect, true);
    if (name) return { ...step, shows: { role: 'heading', name } };
  }
  if (step.check === 'results' || step.check === 'destination') {
    const headings = heading(state);
    if (soleHeading && !headings.length) {
      const [candidate] = state.headings;
      requireEvidence(after.soleHeadingVerified === true && step.check === 'destination' &&
        state.url === step.url && state.url !== start.url &&
        state.scope.role === 'page' && state.headings.length === 1 &&
        candidate.name === step.control.name && Number.isInteger(candidate.level) &&
        candidate.level >= 2 && candidate.level <= 6 &&
        !start.headings.some(h => h.name === candidate.name && h.level === candidate.level));
      return { ...step, shows: identity(candidate), headingLevel: candidate.level };
    }
    requireEvidence(state.scope.role === 'page' && headings.length === 1 && headings[0].name &&
      confirmsHeading(headings[0].name, intent, step));
    if (step.url) requireEvidence(step.url === state.url && state.url !== start.url);
    else requireEvidence(state.url !== start.url && !start.headings.some(h => h.name === headings[0].name));
    return { ...step, url: state.url, shows: identity(headings[0]) };
  }
  requireEvidence(state.url === start.url);
  if (step.scopePath && step.check === 'dismiss') {
    requireEvidence(intent.kind === 'dialogAction' && isDeepStrictEqual(start.scope, step.hides) &&
      state.scope.role === 'page' && after.verified === 'click' && after.domFocus.value.ref &&
      state.controls.some(c => c.role === 'button' && c.ref === after.domFocus.value.ref));
    return step;
  }
  if (step.scopePath && step.check === 'dialog') {
    requireEvidence(intent.kind === 'launcher' && start.scope.role === 'page' && after.verified === 'click' &&
      ['dialog', 'alertdialog'].includes(state.scope.role) && state.scope.name && isDeepStrictEqual(after.modal, state.scope));
    return { ...step, shows: identity(state.scope) };
  }
  if (step.scopePath) {
    if (after.menu) step = { ...step, menu: after.menu };
    const matches = state.controls.filter(c => isDeepStrictEqual(identity(c), step.control) &&
      isDeepStrictEqual(c.within, step.scopePath));
    const [item] = matches;
    requireEvidence(state.scope.role === 'page' && after.verified === step.input &&
      matches.length === 1 && !item.disabled && item.method && item.destination === step.anchor &&
      item.presentation === step.presentation);
    if (step.choice) {
      const result = locateChoice(intent, state.headings, state.controls);
      requireEvidence(result.item === item && isDeepStrictEqual(result.choice, step.choice) &&
        (item.role === 'tab' ? item.selected : item.checked) === true);
    } else if (step.check === 'focus') requireEvidence(after.domFocus.value.ref === item.ref);
    else if (step.check === 'checked') {
      requireEvidence(item.checked === (step.input === 'check'));
      const filterList = verifiedFilter(after.filter);
      if (intent.requireFilter && !filterList) throw new Error('filterUnconfirmed');
      // Receipts from before result verification cover the selection alone.
      if (after.filter !== undefined) {
        requireEvidence(step.input === 'check');
        if (after.cardFilter) {
          requireEvidence(intent.requireFilter && filterList === cardBinding(after.cardFilter));
          screen(after.cardFilter);
          return { ...step, filterList, cardFilter: after.cardFilter };
        }
        return { ...step, filterList };
      }
    } else if (step.check === 'disclosure') {
      requireEvidence(item.expanded === true);
      if (step.sealedPanel) {
        requireEvidence(intent.sealedPanel && /^[0-9a-f]{64}$/.test(after.panelDigest));
        return { ...step, sealedPanel: after.panelDigest };
      }
    } else requireEvidence(step.check === 'hover');
  } else if (step.check === 'dialog') {
    requireEvidence(start.scope.role === 'page' && isDeepStrictEqual(state.scope, step.shows));
  } else if (step.check === 'closure') {
    requireEvidence(isDeepStrictEqual(start.scope, step.hides) && state.scope.role === 'page' &&
      parent?.url === state.url && heading(parent).length === 1 && isDeepStrictEqual(heading(parent), heading(state)));
  } else {
    const matches = state.controls.filter(c => isDeepStrictEqual(identity(c), step.control) &&
      (!step.within || step.within.role === 'dialog' || c.within.some(s => isDeepStrictEqual(s, step.within))));
    requireEvidence(isDeepStrictEqual(start.scope, state.scope) && matches.length === 1);
    const [current] = matches;
    if (step.check === 'value') requireEvidence(current.value === step.value && current.method === step.input);
    else requireEvidence(current.expanded && state.controls.some(item =>
      item.within.some(s => isDeepStrictEqual(s, step.shows))));
  }
  return step;
}
