import assert from 'node:assert/strict';
import { hash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { parseArgs } from 'node:util';
import { restrictRequests } from './network.mjs';
import { consequential, destinationOnly } from './consequential.mjs';
import { unsafeGuestAction, wwwStart } from './interactive.mjs';
import { panelAllowed, panelSubject } from './sealed-panel.mjs';
import { choiceRoles } from './heading-choice.mjs';
import { navigationBase, navigationCandidate, interactiveTarget, prepareInteractive, verifyInteractive } from './interactive-actions.mjs';
import { menuTarget } from './menu-links.mjs';
import { menuEvidence, menuPair, waitForMenu } from './menu-evidence.mjs';
import { cardSample, cardInventory, cardBinding, cardBaseline, cardResult } from './card-filter.mjs';
import { filterSample, filterBaseline, filterResult, verifiedFilter } from './filter-evidence.mjs';
import { articleTemplate, restriction, watchArticle } from './restricted-article.mjs';
import { publicAddress } from './public-guest.mjs';
import { pinEffect, sampleEffect, verifyEffect, replayEffect } from './outcomes.mjs';
import { discoveredTarget, observedContainers, prepareAction, verifyDiscovered, soleHeadingMatches } from './discovered.mjs';
import { selectProject, versionDirectory } from './project.mjs';
import { checkStartingState, verify } from '../../a11yquest-interview/scripts/review.mjs';
import { screen } from '../../a11yquest-interview/scripts/share.mjs';
import { fields, route, text } from '../../a11yquest-interview/scripts/route.mjs';

const read = path => JSON.parse(readFileSync(path, 'utf8'));

function identity(item, roles) {
  fields(item, ['role', 'name']);
  assert(roles.includes(item.role), 'Unsupported control or context.');
  return { role: item.role, name: text(item.name) };
}

const containers = ['dialog', 'region', 'group', 'form', 'navigation', 'main'];
const publicLinkScopes = ['dialog', ...observedContainers];
const results = [...containers, 'heading', 'status', 'button', 'link', 'list'];
const controls = ['button', 'link', 'combobox', 'textbox', 'searchbox'];
const words = s => ' ' + s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim() + ' ';

// Fail closed on unfamiliar phrasing. "Cancel" cannot stand in for "Cancel subscription".
function matchesTarget(target, { name, role }) {
  const label = name.toLowerCase();
  const subject = target.toLowerCase();
  const forms = [label, label + ' ' + role];
  if (role === 'searchbox' || role === 'textbox') forms.push(label + ' field', 'header ' + label + ' field');
  for (const form of forms) {
    for (const phrase of [form, 'the ' + form]) {
      if (subject === phrase || (subject.startsWith(phrase) &&
        /^ (in|on|under|within|inside|from) .+/.test(subject.slice(phrase.length)))) return true;
    }
  }
  return false;
}

// Choose the interaction from reviewed intent, never from the observation file.
function operation(step, { role, name }) {
  const { action, variable, methods } = step;
  const input = role === 'textbox' || role === 'searchbox';
  if (variable) {
    assert('value' in variable, 'Private bindings need a prepared environment.');
    assert(!methods.length, 'This value entry method needs a separate implementation.');
    if (role === 'combobox' && ['Change selection', 'Select', 'Choose'].includes(action)) return 'selectOption';
    if (input && action === 'Enter') return 'fill';
    if (input && action === 'Type') return 'pressSequentially';
    assert.fail('Unsupported value interaction.');
  }
  if (action === 'Press Enter' || (action === 'Activate' && methods.includes('Press Enter'))) {
    assert(!methods.length || methods.includes('Press Enter'), 'Enter is outside the approved methods.');
    assert(input || role === 'button' || role === 'link', 'Unsupported Enter target.');
    return 'press';
  }
  assert(['Activate', 'Click'].includes(action) && ['button', 'link'].includes(role),
    'Unsupported activation. Keep this step pending.');
  const clicks = ['Click', 'Click ' + name, 'Activate ' + name, 'Use the ' + name + ' ' + role,
    'Click the ' + name + ' ' + role];
  assert(!methods.length || methods.some(m => clicks.includes(m)), 'No supported approved click method.');
  return 'click';
}

function bind(step, observation, journey, linkScopes, landing, proof) {
  fields(observation, ['path', 'control', 'within', 'shows', 'hides', 'url']);
  assert(step.path === observation.path, 'Missing, reordered or substituted step.');
  const selection = landing && proof?.choice;
  const control = identity(observation.control, selection ? ['radio', 'tab', 'checkbox']
    : landing ? [...controls, 'checkbox'] : controls);
  const name = words(control.name);
  assert(name.trim() && matchesTarget(step.target, control), 'Check the accessible name against the approved target.');
  const arrival = journey.stop.after === step.path && control.role === 'link' && observation.shows?.role === 'heading';
  assert(!journey.stop.forbid.some(f => !(arrival && destinationOnly.test(f)) && words(f).includes(name)),
    'The control conflicts with a prohibition.');
  const scopes = landing || control.role === 'link' ? linkScopes : containers;
  const within = observation.within === undefined ? undefined : identity(observation.within, scopes);
  // An exact navigation label is distinct from a control inside a dialog.
  // Only the host supplies the independently reconstructed guest evidence.
  const literal = landing && proof?.navigation?.section && proof.check === 'destination' && proof.input === 'click' &&
    control.role === 'link' && step.target === control.name && / dialog$/i.test(control.name) &&
    navigationCandidate({ ...control, within: proof.scopePath }, proof.navigation, control.name);
  if (landing && proof?.check === 'dismiss') {
    assert(step.target === control.name && control.role === 'button' && step.action === 'Activate' &&
      !step.variable && !step.methods.length && proof.input === 'click' && journey.stop.after === step.path &&
      !('shows' in observation || 'url' in observation));
    const hides = identity(observation.hides, ['dialog']);
    assert.deepEqual(within, hides);
    return { path: step.path, instruction: step.instruction, methods: step.methods, outcome: step.outcome,
      control, within, input: 'click', hides };
  }
  if (landing && proof?.check === 'dialog') {
    assert(step.target === control.name && / dialog$/i.test(control.name) && control.role === 'button' &&
      step.action === 'Activate' && !step.variable && !step.methods.length && proof.input === 'click' &&
      (journey.stop.after === step.path || Number.isInteger(proof.nativeFrom)) && !('hides' in observation || 'url' in observation));
    const shows = identity(observation.shows, ['dialog', 'alertdialog']);
    return { path: step.path, instruction: step.instruction, methods: step.methods, outcome: step.outcome,
      control, within, input: 'click', shows };
  }
  if (!literal && words(step.target).includes(' dialog ')) {
    assert(within?.role === 'dialog', 'Identify the named dialog containing this control.');
  }
  if (selection) {
    const input = control.role === 'tab' ? 'click' : 'check';
    assert(step.target === control.name && step.action === (input === 'click' ? 'Activate' : 'Check') &&
      !step.variable && !step.methods.length && proof.input === input && proof.check === 'selected');
    assert(!('shows' in observation || 'hides' in observation || 'url' in observation));
    return { path: step.path, instruction: step.instruction, methods: step.methods, outcome: step.outcome, control, within, input };
  }
  const interaction = landing && ['Focus', 'Hover', 'Check', 'Uncheck'].includes(step.action);
  const input = interaction ? step.action.toLowerCase() : operation(step, control);
  if (interaction) assert(!step.methods.length && !step.variable);
  if (input === 'press') assert(!journey.stop.forbid.some(f => words(f).includes(' enter ')),
    'Enter conflicts with a prohibition.');
  const binding = { path: step.path, instruction: step.instruction, methods: step.methods,
    outcome: step.outcome, control, within, input };
  if (landing && (interaction || control.role === 'button')) {
    assert(!('shows' in observation || 'hides' in observation || 'url' in observation));
    return binding;
  }
  if (step.variable) {
    assert(!('shows' in observation || 'hides' in observation || 'url' in observation),
      'A value step must verify the value on its own control.');
    return { ...binding, value: String(step.variable.value), change: step.action === 'Change selection' };
  }

  assert(('shows' in observation) !== ('hides' in observation), 'Verify exactly one visible state transition.');
  if ('shows' in observation) {
    binding.shows = identity(observation.shows, results);
  } else {
    binding.hides = identity(observation.hides, containers);
    assert(within && within.role === binding.hides.role && within.name === binding.hides.name,
      'Dismiss only the named containing region.');
  }
  if ('url' in observation) {
    const to = URL.parse(text(observation.url));
    assert(to && ['http:', 'https:'].includes(to.protocol) && !to.username && !to.password &&
      to.origin === new URL(landing ?? journey.start.url).origin,
      'Use the exact same-origin destination.');
    binding.url = to.href;
  }
  if (control.role === 'link') assert(binding.url, 'Confirm the link destination.');
  return binding;
}

// Only the operator sets budgets. A candidate may tighten an inherited ceiling.
const bounds = { maxCommands: [64, 1, 1001], maxRepeats: [2, 1, 8],
  timeoutMs: [30000, 250, 120000], maxRepairs: [1, 0, 3] };

function budgets(options, inherited) {
  fields(options, Object.keys(bounds));
  const limits = {};
  for (const [key, [initial, min, max]] of Object.entries(bounds)) {
    const ceiling = inherited ? inherited[key] : max;
    const value = key in options ? options[key] : inherited ? ceiling : initial;
    assert(Number.isSafeInteger(value) && Number.isSafeInteger(ceiling) &&
      value >= min && value <= ceiling && ceiling <= max, 'Invalid or increased execution limit.');
    limits[key] = value;
  }
  return limits;
}

function validateGuest(plan) {
  assert([1, 2].includes(plan.guestPolicy) && plan.environment === 'Public' && !plan.project && !plan.account &&
    !plan.login && !plan.repairDepth, 'Public discovery requires a fresh, independent guest journey.');
  const start = publicAddress(plan.start);
  if (plan.guestPolicy === 2) {
    assert(plan.discovered === 1 && plan.steps.length && start.href === plan.start && !unsafeGuestAction(start.pathname));
    const landing = publicAddress(plan.landing);
    assert(landing.href === plan.landing && (plan.landing === plan.start || plan.landing === wwwStart(plan.start)));
    for (const step of plan.steps) {
      const { input, control, check, url, anchor, scopePath } = step;
      assert(!step.effect && (!step.hides || check === 'dismiss') && step.value === undefined);
      if (Object.hasOwn(step, 'sealedPanel')) {
        assert(step === plan.steps.at(-1) && panelAllowed(control.name, plan.journey.revision > 1) && control.role === 'button' &&
          check === 'disclosure' && input === 'click' && typeof step.sealedPanel === 'string' &&
          /^[0-9a-f]{64}$/.test(step.sealedPanel) && !step.menu && !step.navigation && !step.choice &&
          !scopePath.some(s => unsafeGuestAction(s.name)));
      } else assert(!unsafeGuestAction(control.name));
      assert(Array.isArray(scopePath) && scopePath.every(s => observedContainers.includes(s.role) && typeof s.name === 'string'));
      if (plan.withheldBag || step.protectedAnchor) assert(!scopePath.some(scope => unsafeGuestAction(scope.name)));
      if (Object.hasOwn(step, 'protectedAnchor')) assert(step.protectedAnchor === true && control.role === 'link');
      if (step.nativeFrom !== undefined) {
        assert(check === 'dialog' && step === plan.steps.at(-2) && plan.steps.at(-1).check === 'dismiss' &&
          step.shows?.role === 'dialog' && Number.isInteger(step.nativeFrom) && step.nativeFrom >= 0 &&
          step.nativeFrom <= plan.steps.filter(s => s.check === 'destination').length);
      }
      if (check === 'dismiss') {
        const opener = plan.steps.at(-2);
        assert(step === plan.steps.at(-1) && opener?.check === 'dialog' && opener.nativeFrom !== undefined &&
          control.role === 'button' && input === 'click' && !scopePath.length && !step.choice && !step.navigation &&
          !anchor && !url && !step.menu && !step.shows);
        assert.deepEqual(step.within, opener.shows);
        assert.deepEqual(step.hides, opener.shows);
        continue;
      }
      assert.deepEqual(step.within, scopePath.findLast(part => part.name));
      if (step.navigation?.area === 'sidebar') {
        assert.deepEqual(step.navigation, { area: 'sidebar' });
        assert(['focus', 'hover'].includes(input) && input === check && ['button', 'link'].includes(control.role) &&
          navigationCandidate({ ...control, within: scopePath }, step.navigation, control.name));
      } else if (step.navigation) {
        if (step.navigation.area === 'page') assert.deepEqual(step.navigation, { area: 'page' });
        else assert(['side', 'header'].includes(step.navigation.area));
        if (Object.hasOwn(step.navigation, 'section')) assert(typeof step.navigation.section === 'string' && step.navigation.section.trim());
        assert(control.role === 'link' && input === 'click' &&
          navigationCandidate({ ...control, within: scopePath }, step.navigation, control.name));
      }
      if (check === 'dialog') {
        assert((step === plan.steps.at(-1) || step.nativeFrom !== undefined) && control.role === 'button' && / dialog$/i.test(control.name) &&
          input === 'click' && !step.choice && !step.navigation && !anchor && !url && !step.menu &&
          !scopePath.some(s => unsafeGuestAction(s.name)));
        const shows = identity(step.shows, ['dialog', 'alertdialog']);
        assert(!unsafeGuestAction(shows.name));
      } else if (step.choice) {
        const { heading, level, depth } = step.choice;
        fields(step.choice, ['heading', 'level', 'depth']);
        assert(text(heading) && Number.isInteger(level) && level >= 1 && level <= 6 &&
          Number.isInteger(depth) && depth > 0 && depth <= scopePath.length);
        const section = scopePath[depth - 1];
        assert(['region', 'group', 'main'].includes(section.role) && section.name === heading &&
          !scopePath.some(s => unsafeGuestAction(s.name)));
        assert(!step.navigation && !anchor && !url && !step.shows && check === 'selected' &&
          ['radio', 'checkbox', 'tab'].includes(control.role) && input === (control.role === 'tab' ? 'click' : 'check'));
      } else if (control.role === 'link') {
        const target = publicAddress(url ?? anchor);
        assert(target.origin === landing.origin);
        if (unsafeGuestAction(target.pathname)) assert(step.protectedAnchor && anchor && url === undefined);
        else assert(!step.protectedAnchor);
        assert(input === 'click' ? check === 'destination' && url && !anchor && step.shows?.role === 'heading'
          : !url && anchor && !step.shows && ['focus', 'hover'].includes(input) && check === input);
      } else {
        assert(!anchor && !url && !step.shows);
        if (control.role === 'checkbox') assert(check === 'checked' && ['check', 'uncheck'].includes(input));
        else assert(control.role === 'button' && (input === 'click' ? check === 'disclosure'
          : ['focus', 'hover'].includes(input) && check === input));
      }
    }
    return;
  }
  assert(start.href === plan.start && plan.steps.length && plan.steps.every(step =>
    step.control.role === 'link' && step.input === 'click' && step.shows &&
    publicAddress(step.url).origin === start.origin), 'Only reviewed public document links are supported.');
}

export function verifyEvaluationDigests(digests) {
  assert(Array.isArray(digests) && [1, 2].includes(digests.length) && new Set(digests).size === digests.length);
  for (const value of digests) assert(typeof value === 'string' && /^[a-f0-9]{64}$/.test(value));
}

export function render(plan) {
  let template = readFileSync(new URL('../assets/journey.spec.mjs.in', import.meta.url), 'utf8');
  const mode = Object.hasOwn(plan, 'guestPolicy') ? 'public' : 'prepared';
  const interactive = plan.guestPolicy === 2;
  const article = plan.articlePolicy === 1;
  assert(article || plan.articlePolicy === undefined);
  if (article) {
    assert(plan.guestPolicy === 1 && plan.discovered === 1 && plan.steps.length === 2 &&
      !unsafeGuestAction(new URL(plan.start).pathname));
    assert.deepEqual(plan.coverage, restriction);
    for (const step of plan.steps) {
      assert.deepEqual(step.navigation, { area: 'page' });
      assert(Array.isArray(step.scopePath) && step.scopePath.every(part =>
        observedContainers.includes(part.role) && typeof part.name === 'string'));
      assert(step.check === 'destination' && step.shows.role === 'heading' && !step.headingLevel &&
        !step.choice && !step.effect && !step.menu && !step.anchor && !step.sealedPanel);
      assert(!unsafeGuestAction(step.control.name) && !unsafeGuestAction(new URL(step.url).pathname));
    }
  } else if (plan.guestPolicy === 1) {
    assert(!plan.coverage && !plan.steps.some(step => step.navigation || step.scopePath));
  }
  template = articleTemplate(template, plan);
  const scripts = Object.hasOwn(plan, 'scripts');
  const scriptReasons = Object.hasOwn(plan, 'scriptPolicy');
  if (scriptReasons) assert(scripts && plan.scriptPolicy === 2);
  const storage = Object.hasOwn(plan, 'storagePolicy');
  const legacyRefusal = Object.hasOwn(plan, 'evaluationDigest');
  const recovery = legacyRefusal || Object.hasOwn(plan, 'evaluationDigests');
  const settle = Object.hasOwn(plan, 'evaluationPolicy');
  if (settle) assert(plan.evaluationPolicy === 3 && recovery && !legacyRefusal);
  if (recovery) {
    const first = plan.steps[0];
    assert(interactive && storage && scripts && first.navigation?.area === 'header' &&
      first.control.role === 'link' && first.input === 'click' && first.check === 'destination');
    if (legacyRefusal) {
      assert(!Object.hasOwn(plan, 'evaluationDigests'));
      verifyEvaluationDigests([plan.evaluationDigest]);
      template = template.replace('plan.evaluationDigests', 'plan.evaluationDigest');
    } else verifyEvaluationDigests(plan.evaluationDigests);
  }
  if (storage) assert(interactive && scripts && plan.storagePolicy === 1);
  const styles = Object.hasOwn(plan, 'styles');
  const rules = Object.hasOwn(plan, 'stylePolicy');
  if (rules) assert(styles && plan.stylePolicy === 2);
  const omissions = Object.hasOwn(plan, 'withheldStyles');
  if (omissions) assert(styles && !rules && Number.isInteger(plan.withheldStyles) &&
    plan.withheldStyles > 0 && plan.withheldStyles <= 64);
  const digest = /^[a-f0-9]{64}$/;
  const data = Object.hasOwn(plan, 'menuData');
  const inventory = data && Object.hasOwn(plan.menuData, 'publicLinks');
  const background = Object.hasOwn(plan, 'fetchDigests');
  if (background) assert(storage && Array.isArray(plan.fetchDigests) && (data || plan.fetchDigests.length > 0) &&
    plan.fetchDigests.length + (plan.withheldStyles ?? 0) < 64 &&
    new Set(plan.fetchDigests).size === plan.fetchDigests.length &&
    plan.fetchDigests.every(key => typeof key === 'string' && digest.test(key)));
  const xhr = Object.hasOwn(plan, 'xhrDigest');
  const menu = plan.steps?.[0]?.menu;
  const bag = Object.hasOwn(plan, 'withheldBag');
  if (bag) assert(plan.withheldBag === 1 && menu && xhr, 'A blocked shopping bag request requires a verified menu.');
  const wait = Object.hasOwn(plan, 'menuWait');
  if (wait) assert(menu && storage && plan.menuWait === (xhr ? 'after-denial' : 'ordinary') &&
    ['focus', 'hover'].includes(plan.steps[0].input));
  if (data) {
    const pin = plan.menuData;
    fields(pin, inventory ? ['page', 'address', 'publicLinks', 'target'] : ['page', 'address', 'sha256']);
    if (inventory) {
      assert(Array.isArray(pin.publicLinks) && pin.publicLinks.length > 0 && pin.publicLinks.length <= 32 &&
        new Set(pin.publicLinks).size === pin.publicLinks.length &&
        pin.target === menuTarget(menu.section, menu.link, plan.steps[1].url));
    }
    const keys = inventory ? pin.publicLinks : [pin.sha256];
    assert(wait && background && pin.page === hash('sha256', plan.landing) &&
      [pin.address, ...keys].every(key => typeof key === 'string' && digest.test(key)) &&
      !plan.fetchDigests.includes(pin.address), 'Check the reviewed menu data.');
  }
  if (menu !== undefined) {
    const [opener, link] = plan.steps;
    fields(menu, ['section', 'link']);
    screen(menu);
    assert((xhr || wait) && text(menu.section) && text(menu.link) && menuPair(opener, link, menu) &&
      link.shows?.name.toLowerCase() === menu.link.toLowerCase(), 'Verify the opening menu, link and heading.');
  }
  if (xhr) assert(background && plan.fetchDigests.includes(plan.xhrDigest) &&
    (menu || plan.steps.length === 1 && plan.steps[0].filterList), 'A denied XHR requires an opening page check.');
  const scriptFile = Object.hasOwn(plan, 'inlineScripts');
  const dependencies = Object.hasOwn(plan, 'directImports');
  if (dependencies) assert(scriptFile && storage && !legacyRefusal && Number.isInteger(plan.directImports) &&
    plan.directImports > 0 && plan.directImports <= plan.inlineScripts);
  if (scriptFile) assert(scripts && typeof plan.usesLegacyScripts === 'boolean' &&
    Number.isInteger(plan.inlineScripts) && plan.inlineScripts > 0 && plan.inlineScripts < 64);
  else assert(!Object.hasOwn(plan, 'usesLegacyScripts'));
  if (scripts) {
    assert(interactive && styles && Array.isArray(plan.styles) && Array.isArray(plan.scripts) &&
      plan.scripts.length === plan.styles.length &&
      plan.scripts.every(files => files === null || (files && Object.getPrototypeOf(files) === Object.prototype &&
        Object.keys(files).length > 0 && Object.entries(files).every(([key, value]) =>
          digest.test(key) && typeof value === 'string' &&
          (digest.test(value) || (scriptFile && /^inline:[a-f0-9]{64}$/.test(value)) ||
            (dependencies && /^inline:import:[a-f0-9]{64}$/.test(value)))))));
    if (dependencies) {
      const pages = plan.scripts.filter(files => files && Object.values(files).some(v => v.startsWith('inline:import:')));
      assert.equal(pages.length, plan.directImports);
      for (const files of pages) assert(Object.keys(files).length >= 2 &&
        Object.values(files).filter(v => v.startsWith('inline:import:')).length === 1);
    }
    if (scriptFile) assert.equal(plan.scripts.flatMap(files => Object.values(files ?? {}))
      .filter(value => value.startsWith('inline:')).length, plan.inlineScripts);
  }
  if (styles) {
    assert(interactive && Array.isArray(plan.styles) &&
      plan.styles.length === 1 + plan.steps.filter(step => step.url).length &&
      plan.styles.every(files => files && Object.getPrototypeOf(files) === Object.prototype &&
        Object.entries(files).every(([key, value]) => digest.test(key) && typeof value === 'string' &&
          (digest.test(value) || (omissions && value === 'withheld')))));
    if (omissions) assert.equal(plan.styles.flatMap(Object.values).filter(v => v === 'withheld').length, plan.withheldStyles);
  }
  const inline = Object.hasOwn(plan, 'styleResponses');
  let named = false;
  if (inline || Object.hasOwn(plan, 'inlineStyles')) {
    assert(styles && scripts && Number.isInteger(plan.inlineStyles) && plan.inlineStyles > 0 && plan.inlineStyles < 64);
    const marked = /^inline:[a-f0-9]{64}$/;
    let count = 0;
    assert(Array.isArray(plan.styleResponses) && plan.styleResponses.length === plan.styles.length);
    for (const files of plan.styleResponses) {
      if (files === null) continue;
      assert(files && Object.getPrototypeOf(files) === Object.prototype);
      const before = count;
      for (const [key, value] of Object.entries(files)) {
        assert(digest.test(key) && typeof value === 'string');
        if (/^inline:named:[a-f0-9]{64}$/.test(value)) {
          named = true;
          count++;
        } else if (marked.test(value)) count++;
        else assert(digest.test(value));
      }
      assert(count > before);
    }
    assert.equal(count, plan.inlineStyles);
  }
  // Earlier approvals are bound to exact bytes. Only include the resource
  // policies present when the journey was reviewed.
  const withRecovery = source => source.replace(/^\/\* denial \*\/([^\n]*\n)/gm, (_, line) => recovery ? line : '');
  const withInline = source => source.replace(/^\/\* inline \*\/([^\n]*\n)/gm, (_, line) => inline ? line : '');
  const withData = source => source.replace(/^\/\* data \*\/([^\n]*\n)/gm, (_, line) => data ? line : '');
  const withWait = source => source.replace(/^\/\* wait \*\/([^\n]*\n)/gm, (_, line) => wait ? line : '');
  // Omit the entire setup for ordinary guests. A dismissal must have a
  // validated opener and document index or validateGuest rejects the plan.
  const dismiss = interactive && plan.steps.at(-1)?.check === 'dismiss';
  const withDismiss = source => source.replace(/^\/\* dismiss \*\/([^\n]*\n)/gm, (_, line) => dismiss ? line : '');
  const panel = interactive && plan.steps.at(-1)?.sealedPanel;
  const withPanel = source => source.replace(/^\/\* panel \*\/([^\n]*\n)/gm, (_, line) => panel ? line : '');
  const passive = interactive && plan.steps.some(s => s.protectedAnchor);
  const pageLink = article || interactive && plan.steps.some(step => step.navigation?.area === 'page');
  const withPageLink = source => source.replace(/^\/\* page link \*\/([^\n]*\n)/gm, (_, line) => pageLink ? line : '');
  const sections = interactive && plan.steps.some(step => step.navigation?.section);
  const withSections = (source, include = sections) => source.replace(/^\/\* section \*\/\n([\s\S]*?)^\/\* end section \*\/\n/gm,
    (_, block) => include ? block : '');
  const withPassive = source => source.replace(/^\/\* passive \*\/([^\n]*\n)/gm, (_, line) => passive ? line : '');
  const withXHR = source => source.replace(/^\/\* bag \*\/([^\n]*\n)/gm, (_, line) => bag ? line : '')
    .replace(/^\/\* xhr \*\/([^\n]*\n)/gm, (_, line) => {
      if (!xhr) return '';
      // The first XHR approvals embedded a filter-specific method name and comment.
      return menu ? line : line.replace('forOutcome(', 'forFilter(').replace('Only a verified outcome', 'Only a single filter');
    });
  const withFetch = source => withXHR(source).replace(/^\/\* fetch \*\/([^\n]*\n)/gm, (_, line) => background ? line : '');
  const withStorage = source => source.replace(/^\/\* storage \*\/([^\n]*\n)/gm, (_, line) => storage ? line : '');
  const withScripts = source => source.replace(/^\/\* scripts \*\/([^\n]*\n)/gm, (_, line) => scripts ? line : '');
  const withStyles = source => source.replace(/^\/\* styles \*\/([^\n]*\n)/gm, (_, line) => styles ? line : '');
  let network = restrictRequests.toString();
  if (mode === 'public') {
    validateGuest(plan);
    // Offline public scripts embed the original guard with no permitted
    // origin. They never use its prepared-site HTTP forwarding path.
    network = readFileSync(new URL('../assets/public-network-v1.mjs.in', import.meta.url), 'utf8').trimEnd();
    // Resource progress and its observers belong only to authoring.
    // Keep every previously approved runner byte-identical.
    const forReplay = source => source.replace(/^\/\* author \*\/.*\n/gm, '')
      .replace(/, (?:false, )?resourceProgress\)/g, ')');
    let guest = forReplay(readFileSync(new URL('public-guest.mjs', import.meta.url), 'utf8'));
    if (!data) {
      const menuAccept = "url.search && url.pathname.endsWith('.json') ? 'application/json' : ";
      assert(guest.includes(menuAccept), 'Preserve the approved guest request headers.');
      guest = guest.replace(menuAccept, '');
    }
    if (!styles) guest = guest.replace('url.pathname + url.search', 'url.pathname')
      .replace("url.search ? 'text/css' : 'text/html'", "'text/html'");
    const embed = file => forReplay(withInline(withDismiss(withData(readFileSync(new URL(file, import.meta.url), 'utf8'))))
      .replace(/^\/\* dependency \*\/([^\n]*\n)/gm, (_, line) => dependencies ? line : '')
      .replace(/^\/\* scriptFile \*\/([^\n]*\n)/gm, (_, line) => scriptFile ? line : '')
      .replace(/^\/\* disposition \*\/([^\n]*\n)/gm, (_, line) => inline || scriptFile ? line : '')
      .replace(/^\/\* inventory \*\/([^\n]*\n)/gm, (_, line) => inventory ? line : '')
      .replace(/^import .+\n/gm, ''));
    if (interactive) {
      // The more specific resource name is only for authoring. Preserve approved runner bytes.
      let guard = withPanel(withRecovery(withPassive(withFetch(withStorage(embed('interactive.mjs'))))))
        .replace(/^\/\* settle \*\/([^\n]*\n)/gm, (_, line) => settle ? line : '')
        .replace('evaluation?.seal(stopped)', settle ? 'evaluation?.seal(stopped)' : 'evaluation?.seal()')
        .replace('}, digest, initiators);', '}, digest);')
        .replace('stopOperation(event)', "outside('operation')")
        .replace(/stopOperation\('[a-zA-Z]+'\)/g, 'outside()')
        .replace(/checkOperation\('[a-zA-Z]+', /g, 'requireScope(');
      if (recovery && !legacyRefusal) guard = guard.replace(/^\/\* pair \*\//gm, '');
      else guard = guard.replace(/^\/\* pair \*\/.*\n/gm, '')
        .replace('context.addInitScript(key =>', 'context.addInitScript(() =>')
        .replace('}, refusalKey);', '});');
      if (legacyRefusal) {
        // Prior approvals bind the exact single-refusal runner, including its observer.
        guard = embed('../assets/blocked-evaluation-v1.mjs.in') + '\n' +
          guard.replaceAll('evaluationDigests', 'evaluationDigest').replace('= evaluationDigest.length;', '= 1;')
            .replace("!msg.text().startsWith('a11yQuest:blocked-evaluation')", "msg.text() !== 'a11yQuest:blocked-evaluation'")
            .replace('evaluation.reported(msg.text(), refusalKey)', 'evaluation.reported()')
            .replace("'a11yQuest:blocked-evaluation', key", "'a11yQuest:blocked-evaluation'")
            .replace('refused(++ordinal)', 'refused()');
      } else if (recovery) {
        // Retain the exact immediate check for approvals made before synchronization.
        const observer = settle ? 'blocked-evaluation.mjs' : '../assets/blocked-evaluation-v2.mjs.in';
        guard = embed('script-initiator.mjs') + '\n' + embed(observer) + '\n' + guard;
      } else guard = guard.replace("() => warn('a11yQuest:scope-stop')", "() => console.warn('a11yQuest:scope-stop')");
      if (dependencies) {
        // A fresh observer is required even without evaluation recovery.
        guard = guard.replace('observeScriptRequests(auditSession)', 'observeScriptRequests(await context.newCDPSession(page))');
        if (!recovery) guard = embed('script-initiator.mjs') + '\n' + guard;
        guard = "import { createRequire } from 'node:module';\nconst importParser = createRequire(import.meta.url);\n" +
          embed('script-source-diagnostic.mjs') + embed('direct-import.mjs') + guard;
      } else if (scriptFile) {
        guard = guard.replace('const importDigest = await styles.declaredScript', 'await styles.declaredScript')
          .replace('scriptDigest, importDigest };', 'scriptDigest };');
      }
      assert(!/stopOperation|checkOperation|observePolicy/.test(guard));
      // Keep the approved bare-only runner byte-identical, including its narrower checks.
      let inlinePolicy = inline || scriptFile ? '\n' + embed('inline-disposition.mjs') : '';
      if (inline) inlinePolicy += embed('inline-styles.mjs');
      if (!scriptFile) {
        guard = guard.replace("(kind === 'stylesheet' || kind === 'script')", "kind === 'stylesheet'")
          .replace('inlineFileProblem', 'inlineStyleProblem');
        inlinePolicy = inlinePolicy.replace('inlineFileProblem', 'inlineStyleProblem').replace('(?:css|m?js)', 'css');
      } else if (!inline) {
        guard = guard.replace("(kind === 'stylesheet' || kind === 'script')", "kind === 'script'");
      }
      if (named || scriptFile) inlinePolicy = inlinePolicy.replace(/^\/\* named \*\//gm, '');
      else if (inline) {
        inlinePolicy = inlinePolicy.replace(/^\/\* named \*\/.*\n/gm, '')
          .replace('headersDistinct }, url)', 'headersDistinct })')
          .replace('inline, type, body, disposition)', 'inline, type, body)')
          .replace('const value =\n          inline ?', 'const value = inline ?');
        guard = guard.replace('inlineStyleProblem(response, url)', 'inlineStyleProblem(response)')
          .replace("verifyStyle(inline, type, body, headers['content-disposition'])", 'verifyStyle(inline, type, body)');
      }
      // Only a new visit can authorize the landing origin in its disposable context.
      if (!storage) {
        guard = guard.replace("sandbox allow-scripts allow-same-origin; worker-src 'none';", 'sandbox allow-scripts;');
        assert(!guard.includes('allow-same-origin'));
      }
      // An omission needs to recognize protected addresses but cannot enable operator-authorized fetches.
      let css = styles ? embed('static-styles.mjs') : '';
      // Prior approvals bind the original script checks byte for byte.
      const mediaFile = scriptReasons ? 'script-media.mjs' : '../assets/script-media-v1.mjs.in';
      let media = scripts ? embed(mediaFile) : '';
      if (!scriptFile) {
        // Recreate the earlier parser and script checks for previously approved runner bytes.
        css = css.replace('const styles = Array.from(', 'return Array.from(')
          .replace('const addresses = links => new Set(', 'return new Set(');
        media = media.replaceAll('doc.pinned', 'doc.legacy').replace('legacy || response.scriptDigest', 'legacy')
          .replace('let value = hash(', 'const value = hash(');
        if (!inline) css = css.replace('links.filter(href => href.length', "links.filter(href => href.includes('?') && href.length");
      }
      const resources = (css + inlinePolicy + media +
        (inventory ? embed('menu-links.mjs') : '') +
        (data ? embed('menu-data.mjs') : '') + (background ? withXHR(embed('setup-fetch.mjs')) : '') + withScripts(withStyles(guard)))
        .replace(/^\/\* omit \*\/\n([\s\S]*?)^\/\* end omit \*\/\n/gm, (_, block) => omissions ? block : '');
      network += '\n' + guest + (rules || omissions ? embed('operator-style.mjs') : '') + (rules
        ? resources.replace(/^\/\* rules \*\//gm, '')
        : resources.replace(/^\/\* rules \*\/.*\n/gm, '')
          .replace(' || listed(input)', '').replace(' || styles.listed(parsed.href)', ''));
    } else {
      // Preserve the signed bytes of document-only journeys from before
      // the pinned connection acquired an optional resource reader.
      network += '\n' + guest.replace('counts, readResponse)', 'counts)')
        .replace('    if (readResponse) return await readResponse(response);\n', '')
        .replace('export { destination, documentBytes };\n', '');
    }
    if (article) network += '\n' + watchArticle;
    if (interactive || article) {
      network += '\nconst observedContainers = ' + JSON.stringify(observedContainers) + ';\n';
      if (interactive) network += 'const pointerPositions = new WeakMap();\n';
      const choices = plan.steps.some(step => step.choice);
      if (choices) network += embed('heading-choice.mjs');
      const modal = plan.steps.some(step => step.check === 'dialog');
      const sidebar = plan.steps.some(step => step.navigation?.area === 'sidebar');
      if (!choices && (modal || sidebar || pageLink || panel)) network += 'const choiceRoles = new Set(' + JSON.stringify([...choiceRoles]) + ');\n';
      if (panel) {
        const proof = embed('sealed-panel.mjs');
        // Only a later revision can retain a seal for an ordinary label.
        // Keep the exact guard bytes of previously approved subjects.
        const policy = 'panelAllowed(name, true)';
        assert(proof.includes(policy), 'Preserve the original final section policy.');
        network += panelSubject(plan.steps.at(-1).control.name)
          ? proof.replace(policy, 'panelSubject(name)') : panelAllowed + '\n' + proof;
      }
      if (modal) network += embed('dialog-launcher.mjs');
      if (dismiss) network += embed('dialog-action.mjs');
      const targeting = article ? [interactiveTarget] : [interactiveTarget, prepareInteractive, verifyInteractive];
      const actions = withPanel(withDismiss(withPassive(targeting.join('\n'))))
        .replace(/^\/\* modal \*\/([^\n]*\n)/gm, (_, line) => modal ? line : '')
        .replace(/^\/\* choice \*\/([^\n]*\n)/gm, (_, line) => choices ? line : '');
      if (sections || modal) network += navigationBase + '\n';
      const candidate = withPageLink(withSections(navigationCandidate.toString()))
        .replace(/^\/\* sidebar \*\/([^\n]*\n)/gm, (_, line) => sidebar ? line : '');
      network += plan.steps.some(step => step.navigation)
        ? candidate + '\n' + actions.replace(/^\/\* navigation \*\//gm, '')
        : actions.replace(/^\/\* navigation \*\/.*\n/gm, '');
      if (menu) network += '\n' + [menuPair, withWait(menuEvidence.toString())].join('\n');
      if (wait) network += '\n' + waitForMenu;
    }
  }
  const discovered = plan.discovered === 1;
  const sole = discovered && plan.steps.some(step => Object.hasOwn(step, 'headingLevel'));
  if (sole) {
    const [step] = plan.steps;
    assert(mode === 'public' && plan.steps.length === 1 && step.check === 'destination' &&
      step.shows.role === 'heading' && step.shows.name === step.control.name &&
      Number.isInteger(step.headingLevel) && step.headingLevel >= 2 && step.headingLevel <= 6,
      'Use the reviewed level of the only heading on a public destination.');
    network += '\n' + soleHeadingMatches;
  }
  let filters = false;
  for (const step of plan.steps ?? []) {
    if (step.filterList === undefined) continue;
    assert(discovered && interactive && mode === 'public' && step.input === 'check' && step.check === 'checked' &&
      (step.filterList === null || (typeof step.filterList === 'string' && /^[a-f0-9]{64}$/.test(step.filterList) &&
        step.scopePath.at(-1)?.role === 'group' && step.scopePath.at(-1).name)));
    if (step.filterList) filters = true;
  }
  const cards = plan.steps?.find(step => step.cardFilter);
  if (cards) {
    // A single final card filter can follow navigation. Never use its
    // comparison in place of an earlier explicitly linked list check.
    assert(filters && plan.steps.at(-1) === cards && plan.steps.filter(step => step.filterList).length === 1 &&
      cards.filterList === cardBinding(cards.cardFilter));
    fields(cards.cardFilter, ['heading', 'region', 'field']);
    for (const key of ['heading', 'region', 'field']) assert(text(cards.cardFilter[key]).length <= 128);
    screen(cards.cardFilter);
    network += '\n' + [cardSample, cardInventory, cardBinding, cardBaseline, cardResult, verifiedFilter].join('\n');
    network += '\nconst filterBaseline = cardBaseline, filterResult = cardResult;\n';
  } else if (filters) network += '\n' + [filterSample, filterBaseline, filterResult, verifiedFilter].join('\n');
  const outcomes = discovered && plan.steps.some(step => step.effect);
  if (outcomes) {
    assert(mode === 'prepared' && plan.environment === 'Local');
    network += '\n' + [pinEffect, sampleEffect, verifyEffect, replayEffect].join('\n');
  }
  if (discovered) {
    const last = plan.steps.at(-1);
    assert(last && plan.steps.findIndex(step => step.path === plan.stop.after) === plan.steps.length - 1,
      'Stop at the reviewed final step.');
    if (plan.stop.forbid.some(rule => destinationOnly.test(rule))) {
      assert(last.check === 'destination' && last.input === 'click' && last.control.role === 'link' &&
        last.url && last.shows?.role === 'heading' && last.shows.name, 'Verify the final link and stop on arrival.');
    }
    assert(mode === 'public' || (plan.environment === 'Local' && /^http:\/\/127\.0\.0\.1:\d+\/$/.test(plan.start)));
    const shared = withSections([discoveredTarget, prepareAction, verifyDiscovered].join('\n'), sections || pageLink);
    // Preserve the previously approved section-only guard byte for byte.
    network += '\n' + (pageLink ? shared : shared.replace(
      "(action.navigation?.section || action.navigation?.area === 'page')", 'action.navigation?.section'));
  }
  // A callback preserves literal $ replacement tokens in serialized page data.
  return withPassive(withFetch(withScripts(withStyles(withStorage(withWait(withData(withDismiss(withInline(withRecovery(template)))))))))).replace(/^\/\* (interactive|classic) \*\/([^\n]*\n)/gm, (_, scope, line) =>
    (scope === 'interactive') === interactive ? line : '')
    .replace(/^\/\* menu \*\/([^\n]*\n)/gm, (_, line) => menu ? line : '')
    .replace(/^\/\* filter \*\/([^\n]*\n)/gm, (_, line) => filters ? line : '')
    .replace(/^\/\* (sole|regular) \*\/([^\n]*\n)/gm, (_, scope, line) =>
    (scope === 'sole') === sole ? line : '')
    .replace(/^\/\* (outcomes|existing) \*\/([^\n]*\n)/gm, (_, scope, line) =>
      (scope === 'outcomes') === outcomes ? line : '')
    .replace(/^\/\* (public|prepared) \*\/([^\n]*\n)/gm, (_, scope, line) => scope === mode ? line : '')
    .replace(/^\/\* (discovered|standard) \*\/([^\n]*\n)/gm, (_, scope, line) =>
      (scope === 'discovered') === discovered ? line : '')
    .replace('/* NETWORK */', () => network)
    .replace('/* CONSEQUENCES */', () => 'const consequential = [\n  ' + consequential.join(',\n  ') + ',\n];')
    .replace('/* PLAN */', () => JSON.stringify(plan, null, 2));
}

function repair(plan, prior) {
  const result = prior.unassisted;
  const index = result?.confirmed?.length;
  const step = plan.steps[index];
  assert(prior.target === 'playwright' && prior.reviewKey === plan.reviewKey &&
    result?.outcome === 'indeterminate' && result.reason === 'identity' &&
    Array.isArray(result.confirmed) && step && step.path === result.stoppedAt &&
    result.confirmed.every((path, i) => path === plan.steps[i].path) &&
    prior.commandCount === index + (plan.login ? 2 : 1) && typeof prior.run === 'string' &&
    /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(prior.run),
    'Link an interrupted run that stopped before acting on this control.');
  assert(step.within, 'Only add a named scope to the unresolved control.');
  assert(Number.isSafeInteger(prior.repairDepth) && prior.repairDepth >= 0 &&
    prior.repairDepth < plan.limits.maxRepairs, 'Repair budget exhausted.');
  assert(Number.isSafeInteger(prior.authorizedSteps) && prior.authorizedSteps > index &&
    prior.authorizedSteps <= prior.maxSteps && prior.maxSteps <= plan.steps.length,
    'Check the original execution boundary.');

  // Undo exactly one change and reconstruct the old script byte for byte.
  // This binds even the other observations, effect checks and previous limits.
  const original = { ...plan, limits: budgets({}, prior.limits), maxSteps: prior.maxSteps,
    repairDepth: prior.repairDepth, repairOf: prior.repairOf, steps: plan.steps.with(index, { ...step, within: undefined }) };
  assert(hash('sha256', render(original)) === prior.scriptSha256,
    'The proposed repair changes more than the unresolved scope.');
  plan.maxSteps = prior.authorizedSteps;
  plan.repairDepth = prior.repairDepth + 1;
  plan.repairOf = { run: prior.run, scriptSha256: prior.scriptSha256 };
}

export function compile(reviewed, observed, previous, limits = {}, catalog) {
  return compilePlan(reviewed, observed, { previous, limits, catalog });
}

function compilePlan(reviewed, observed, { previous, limits, catalog, linkScopes = containers, landing, checks }) {
  verify(reviewed);
  const selection = selectProject(reviewed.draft, catalog);
  const { definition, environment } = reviewed.draft;
  const { journey } = definition;
  const { id, revision, start } = journey;
  const actions = route(definition);
  const reviewKey = reviewed.review.key;
  if (observed === undefined) {
    return { reviewKey, ...selection, environment, start, forbid: journey.stop.forbid, steps: actions.map(
      ({ path, instruction, methods, outcome }) => ({ path, instruction, methods, outcome })) };
  }
  fields(observed, ['reviewKey', 'steps']);
  screen(observed.steps);
  assert(observed.reviewKey === reviewKey, 'Observe the exact reviewed revision.');
  assert(Array.isArray(observed.steps) && observed.steps.length === actions.length,
    'Supply one observation for every expanded step in order.');
  const url = new URL(start.url);
  assert(url.protocol === 'https:' || ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname),
    'Use HTTPS or a loopback test site.');
  if (!selection) checkStartingState(reviewed.draft);
  let dialog;
  const steps = actions.map((step, i) => {
    try {
      const bound = bind(step, observed.steps[i], journey, linkScopes, landing, checks?.[i]);
      if (dialog) assert(bound.within?.role === 'dialog' && bound.within.name === dialog,
        'Keep the interaction inside the dialog just opened.');
      if (bound.shows?.role === 'dialog') dialog = bound.shows.name;
      if (bound.hides?.role === 'dialog') dialog = undefined;
      return bound;
    } catch (error) {
      if (!(error instanceof assert.AssertionError)) throw error;
      assert.fail('Step ' + (i + 1) + '. ' + error.message);
    }
  });
  const plan = { journey: { id, revision }, reviewKey, ...selection, environment, start: url.href, conditions: start.conditions,
    stop: journey.stop, steps, limits: budgets(limits, previous?.limits), maxSteps: steps.length, repairDepth: 0 };
  if (plan.login) assert(plan.limits.maxCommands >= 2, 'Allow commands for sign-in and the starting visit.');
  if (previous !== undefined) repair(plan, previous);
  return plan;
}

// Selected by the trusted host, never by page data or a missing catalog entry.
export function compileGuest(reviewed, observed, limits = {}) {
  assert(observed && !reviewed.draft.project && !reviewed.draft.account);
  const plan = { ...compilePlan(reviewed, observed, { limits, linkScopes: publicLinkScopes }), guestPolicy: 1 };
  validateGuest(plan);
  return plan;
}

export function compileInteractive(reviewed, observed, limits, landing, checks) {
  assert(observed && !reviewed.draft.project && !reviewed.draft.account && landing);
  return { ...compilePlan(reviewed, observed, { limits, linkScopes: publicLinkScopes, landing, checks }), guestPolicy: 2, landing };
}

function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true, options: {
      'repair-of': { type: 'string' }, limits: { type: 'string' }, project: { type: 'string' },
      'public-guest': { type: 'boolean' },
    },
  });
  const [record, observations, destination] = positionals;
  const reviewed = read(record);
  const catalog = 'project' in values ? read(join(text(values.project), 'project.json')) : undefined;
  if (positionals.length === 1 && !('repair-of' in values || 'limits' in values)) {
    console.log(JSON.stringify(compile(reviewed, undefined, undefined, {}, catalog), null, 2));
    return;
  }
  assert(positionals.length === 3, 'Supply the reviewed file, observation file and new output directory.');
  const source = values['repair-of'];
  let prior;
  if (source !== undefined) {
    const bytes = readFileSync(source);
    assert(basename(source) === hash('sha256', bytes) + '.json', 'Use the original unchanged private result.');
    prior = JSON.parse(bytes);
    fields(prior);
  }
  const limits = 'limits' in values ? read(values.limits) : {};
  assert(!values['public-guest'] || (!catalog && !source), 'A public guest cannot use a project or repair.');
  const plan = values['public-guest'] ? compileGuest(reviewed, read(observations), limits)
    : compile(reviewed, read(observations), prior, limits, catalog);
  const script = render(plan);
  const output = catalog ? versionDirectory(values.project, reviewed, destination, source) : destination;
  mkdirSync(output, { mode: 0o700 });
  // One successor per original, including concurrent proposals. Only the
  // trusted host can choose a workspace and preserve the local receipts.
  if (prior) {
    try { writeFileSync(source + '.repair', hash('sha256', script), { flag: 'wx', mode: 0o600 }); }
    catch { assert.fail('Cannot reserve another repair for this result.'); }
  }
  writeFileSync(join(output, 'journey.spec.mjs'), script, { flag: 'wx', mode: 0o600 });
  console.log('Generated an unexecuted test. Review the actions before separately permitting a run.');
  console.log(hash('sha256', script));
}

if (import.meta.main) {
  try { main(); }
  catch (error) {
    console.error(error instanceof assert.AssertionError ? error.message :
      error.code === 'EEXIST' ? 'Choose an unused output folder.' : 'Check the command and private JSON files.');
    process.exitCode = 1;
  }
}
