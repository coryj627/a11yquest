// Local evidence for the next planning phase. No reader commands, credentials,
// author prose, raw trees, observation references or authority to act.
import assert from 'node:assert/strict';
import { isDeepStrictEqual } from 'node:util';
import { route } from '../skills/a11yquest-interview/scripts/route.mjs';
import { screen } from '../skills/a11yquest-interview/scripts/share.mjs';
import { savedGuestMode } from './author.mjs';
import { identity } from './intent.mjs';

function cues(observation, step) {
  const state = observation.browserState.value;
  const headings = state.headings.filter(h => h.level === 1);
  const context = { scope: state.scope };
  if (headings.length === 1 && headings[0].name) context.mainHeading = headings[0].name;
  const focus = observation.domFocus;
  if (focus.state !== 'observed') return { ...context, domFocus: { state: 'missing' } };
  const { tag, ref } = focus.value;
  // Do not name unrelated focused controls or infer a reader position.
  const matches = state.controls.filter(item => isDeepStrictEqual(identity(item), step.control) &&
    item.presentation === step.presentation && (item.role !== 'link' || item.destination === (step.url ?? step.anchor)) &&
    (!step.within || isDeepStrictEqual(state.scope, step.within) ||
      item.within.some(s => isDeepStrictEqual(s, step.within))));
  const onControl = matches.length === 1 && ref && matches[0].ref === ref;
  return { ...context, domFocus: { state: 'observed', tag, ...(onControl && { control: step.control }) } };
}

export function readerEvidence(step, before, after) {
  return { path: step.path, verifiedInput: step.input, before: cues(before, step), after: cues(after, step) };
}

// The workspace has just checked the private record, re-derived its ordered
// bindings and collected the corresponding observations from hashed receipts.
export function readerHandoff(record, evidence, supplied) {
  const { plan, reviewed } = record;
  const guestMode = savedGuestMode(plan);
  const actions = route(reviewed.draft.definition);
  assert.equal(actions.length, evidence.length);
  const steps = actions.map(({ path, action, outcome }, i) => {
    const { control, within, input, presentation, initial, value, check, url, shows, hides, parentHeading, headingLevel, effect } = plan.steps[i];
    assert(path === evidence[i].path && path === plan.steps[i].path);
    const { verifiedInput, ...observed } = evidence[i];
    if (guestMode) {
      // The confirmed dispatch and outcome establish this input alone.
      // Even focus on the exact control can come from Playwright's focus().
      assert(verifiedInput && verifiedInput === input);
      Object.assign(observed, { verifiedInput, keyboardReachability: 'unmeasured', keyboardActivation: 'unmeasured' });
    }
    const gaps = [];
    for (const phase of ['before', 'after']) {
      const sample = observed[phase];
      const when = ' ' + phase + ' the action.';
      if (sample.scope.role === 'page' && !sample.mainHeading) gaps.push('No unique main heading' + when);
      if (sample.domFocus.state === 'missing') gaps.push('DOM focus was unavailable' + when);
      else if (!sample.domFocus.control) gaps.push('DOM focus could not be mapped to this control' + when);
    }
    return { path, action, control, within, scopePath: plan.steps[i].scopePath, presentation, input, initial, value,
      ...(plan.steps[i].choice && { choice: plan.steps[i].choice }),
      transition: { check, url, shows, hides, parentHeading, headingLevel, outcome, effect }, observed, gaps };
  });
  const body = { format: plan.coverage ? 3 : guestMode ? 2 : 1,
    ...(plan.coverage && { coverage: plan.coverage }), ...(guestMode && { guestMode }), journey: plan.journey, environment: plan.environment,
    start: plan.start, landing: plan.landing, conditions: plan.conditions, steps, stop: plan.stop, source: 'Playwright exploration',
    ...(plan.storagePolicy && { storagePolicy: plan.storagePolicy }),
    ...(plan.xhrDigest && { withheldXHR: 1 }),
    ...(plan.withheldBag && { withheldBag: plan.withheldBag }),
    ...(plan.menuData && { menuReads: 1 }),
    ...(plan.menuData?.publicLinks && { menuDataPolicy: 2 }),
    ...(plan.fetchDigests?.length && { withheldFetches: plan.fetchDigests.length }),
    ...(plan.withheldStyles && { withheldStyles: plan.withheldStyles }),
    ...(plan.inlineStyles && { inlineStyles: plan.inlineStyles }),
    ...(plan.inlineScripts && { inlineScripts: plan.inlineScripts }),
    ...(plan.directImports && { directImports: plan.directImports }),
    ...((plan.evaluationDigests || plan.evaluationDigest) && { blockedEvaluation: plan.evaluationDigests?.length ?? 1 }),
    assumptions: reviewed.draft.assumptions, readerOutput: 'unmeasured', readerPosition: 'unmeasured',
    readerScript: 'unavailable' };
  screen(body);
  // Normalize optional properties for a round trip through private JSON.
  const packet = JSON.parse(JSON.stringify({ reviewKey: record.key, ...body }));
  if (supplied !== undefined && !isDeepStrictEqual(supplied, packet)) throw new Error('Reader handoff mismatch.');
  return packet;
}
