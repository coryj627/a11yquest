import assert from 'node:assert/strict';
import { hash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { preview, verify } from '../skills/a11yquest-interview/scripts/review.mjs';
import { wwwStart } from '../skills/a11yquest-playwright/scripts/interactive.mjs';
import { compile, compileGuest, compileInteractive, verifyEvaluationDigests } from '../skills/a11yquest-playwright/scripts/generate.mjs';
import { definitionFor } from './author.mjs';
import { actionText, checkText, decisionText } from './guided.js';
import { capability, menuRequest, openingMenu, permitsSoleHeading, proposal, repeatedResult, requirements, resolve } from './intent.mjs';
import { menuTarget } from '../skills/a11yquest-playwright/scripts/menu-links.mjs';
import { confirmedStep } from './interaction.mjs';
import { restriction } from '../skills/a11yquest-playwright/scripts/restricted-article.mjs';
import { revise } from './revision.mjs';

function revisionFrom(file, { key, digest, request }) {
  assert(file && file.digest === digest);
  const bytes = readFileSync(file.path);
  assert.equal(hash('sha256', bytes), digest);
  const parent = JSON.parse(bytes);
  verify(parent.reviewed);
  assert(parent.key === key && parent.reviewed.review.key === key && parent.source.type === 'discovered');
  assert.deepEqual(parent.draft, parent.reviewed.draft);
  return revise(parent, request);
}

// Read only receipts from the completed visit. Never accept a path, a mapping
// or a proposed check from the client. Rebuild against the screened observations
// so a well-formed definition alone cannot substitute a different interaction.
export function discovered(root, source, fixtureURL, collect, parentFile, simulateCart) {
  const { type, version, visit, files, limits } = source;
  assert(type === 'discovered' && version === 1 && /^[a-f0-9-]{36}$/.test(visit));
  const dir = join(root, 'exploration-' + visit);
  const used = new Set();
  function receipt(name) {
    const bytes = readFileSync(join(dir, name + '.json'));
    assert.equal(hash('sha256', bytes), files[name]);
    const item = JSON.parse(bytes);
    assert.equal(item.id, visit);
    used.add(name);
    return item;
  }
  const start = receipt('started');
  const { url, environment, route } = start;
  const interactive = source.interactive === true;
  const article = source.articlePolicy === 1;
  assert(article || source.articlePolicy === undefined);
  assert.equal(start.articlePolicy, source.articlePolicy);
  assert.equal(start.interactive, source.interactive);
  assert.equal(start.xhrPolicy, source.xhrPolicy);
  assert.equal(start.fetchPolicy, source.fetchPolicy);
  if (source.fetchPolicy !== undefined) assert(source.fetchPolicy === 1 && source.storagePolicy === 1);
  assert.equal(start.storagePolicy, source.storagePolicy);
  if (source.storagePolicy !== undefined) assert(source.storagePolicy === 1 && source.scriptPolicy !== undefined);
  assert.equal(start.scriptPolicy, source.scriptPolicy);
  if (source.scriptPolicy !== undefined) assert(interactive && [1, 2].includes(source.scriptPolicy) && source.stylePolicy);
  assert.equal(start.stylePolicy, source.stylePolicy);
  if (source.stylePolicy !== undefined) assert(interactive && [1, 2].includes(source.stylePolicy));
  if (interactive) assert(environment === 'Public' && start.permission);
  assert(environment === 'Public' || (environment === 'Local' && url === fixtureURL &&
    /^http:\/\/127\.0\.0\.1:\d+\/$/.test(url)));
  assert.deepEqual(start.limits, limits);
  const { tasks, actions, forbid } = route;
  assert.deepEqual(start.edit, source.edit);
  const revision = source.edit && revisionFrom(parentFile, source.edit);
  if (revision) {
    const prior = revision.parent.plan;
    assert.equal(prior.guestPolicy === 2, interactive);
    assert.equal(prior.articlePolicy, source.articlePolicy);
    assert(prior.start === url && prior.environment === environment);
    assert.equal(revision.brief, tasks.join('\n'));
    assert.deepEqual(source.limits, revision.parent.source.limits);
  }
  assert.deepEqual(route, JSON.parse(JSON.stringify(requirements(tasks.join('\n'), interactive || article ? url : undefined, revision?.retainPanel))));
  assert(!route.problem && !capability(route, environment, simulateCart, interactive, article));
  const finish = receipt('finished');
  assert(finish.status === 'complete' && !finish.uncertain && finish.url === url && finish.environment === environment);
  assert.equal(finish.articlePolicy, source.articlePolicy);
  if (article) {
    assert(start.permission && !start.interpretation && !finish.answers.length && !finish.interactive);
    assert.equal(finish.commands, 3);
    assert.equal(finish.requests, 3);
    assert.equal(finish.blockedRequests, 0);
    assert.equal(finish.anchorNavigations, 2);
    for (const item of [source, start, finish]) assert.deepEqual(item.coverage, restriction);
  }
  assert.equal(finish.xhrPolicy, source.xhrPolicy);
  assert.equal(start.evaluationPolicy, source.evaluationPolicy);
  assert.equal(finish.evaluationPolicy, source.evaluationPolicy);
  if (source.evaluationPolicy !== undefined) assert([1, 2, 3].includes(source.evaluationPolicy) && interactive &&
    source.storagePolicy === 1 && !revision && actions[0]?.kind === 'link' && actions[0].navigation?.area === 'header');
  if (finish.evaluationDigests !== undefined) {
    assert([2, 3].includes(source.evaluationPolicy) && finish.evaluationDigest === undefined && !finish.boundary);
    verifyEvaluationDigests(finish.evaluationDigests);
    assert.equal(finish.blockedEvaluation, finish.evaluationDigests.length);
  } else if (finish.blockedEvaluation !== undefined || finish.evaluationDigest !== undefined) {
    assert(source.evaluationPolicy === 1 && finish.blockedEvaluation === 1 && !finish.boundary);
    verifyEvaluationDigests([finish.evaluationDigest]);
  }
  const request = [2, 3].includes(source.xhrPolicy) && menuRequest(actions);
  if (source.xhrPolicy !== undefined) assert(source.fetchPolicy === 1 && !revision &&
    (source.xhrPolicy === 1 && actions.length === 1 && actions[0].requireFilter || request));
  assert.equal(start.menuWait, source.menuWait);
  assert.equal(finish.menuWait, source.menuWait);
  if (source.menuWait !== undefined) assert(source.menuWait === 1 && source.xhrPolicy === 3 &&
    request && ['focus', 'hover'].includes(actions[0].kind));
  assert.equal(start.menuDataPolicy, source.menuDataPolicy);
  assert.equal(finish.menuDataPolicy, source.menuDataPolicy);
  if (source.menuDataPolicy !== undefined) {
    assert.equal(source.menuDataPolicy, start.menuData.publicLinks ? 2 : 1);
    assert(source.menuWait && finish.menuReads === 1);
    assert.equal(start.menuData.page, hash('sha256', finish.landing));
    assert(!finish.fetchDigests?.includes(start.menuData.address));
  } else {
    assert.equal(start.menuData, undefined);
    assert.equal(finish.menuReads, undefined);
  }
  if (finish.withheldBag !== undefined) assert(source.xhrPolicy === 3 && request && finish.withheldXHR === 1 && finish.withheldBag === 1);
  assert.equal(finish.fetchPolicy, source.fetchPolicy);
  if (finish.withheldFetches !== undefined || finish.fetchDigests !== undefined) {
    assert(source.fetchPolicy === 1 && Array.isArray(finish.fetchDigests) && finish.fetchDigests.length > 0);
    assert.equal(finish.withheldFetches, finish.fetchDigests.length);
    assert(finish.requests + (finish.withheldStyles ?? 0) + finish.withheldFetches <= 64);
  }
  if (finish.withheldXHR !== undefined || finish.xhrDigest !== undefined) {
    assert((source.xhrPolicy === 1 || request) && finish.withheldXHR === 1 && typeof finish.xhrDigest === 'string' &&
      finish.fetchDigests?.includes(finish.xhrDigest));
  }
  assert.equal(finish.storagePolicy, source.storagePolicy);
  assert.equal(finish.scriptPolicy, source.scriptPolicy);
  assert.equal(Array.isArray(finish.scripts), source.scriptPolicy !== undefined);
  if (finish.directImports !== undefined) {
    assert(source.storagePolicy === 1 && Number.isInteger(finish.directImports) &&
      finish.directImports > 0 && finish.directImports <= finish.inlineScripts);
    assert.equal(finish.scripts.flatMap(files => Object.values(files ?? {}))
      .filter(value => value.startsWith('inline:import:')).length, finish.directImports);
  }
  if (finish.inlineScripts !== undefined) {
    assert(source.scriptPolicy && Number.isInteger(finish.inlineScripts) && finish.inlineScripts > 0 &&
      finish.inlineScripts < finish.requests);
    assert.equal(finish.scripts.flatMap(files => Object.values(files ?? {}))
      .filter(value => value.startsWith('inline:')).length, finish.inlineScripts);
  }
  assert.equal(finish.stylePolicy, source.stylePolicy);
  assert.equal(Array.isArray(finish.styles), Boolean(source.stylePolicy));
  if (finish.inlineStyles !== undefined || finish.styleResponses !== undefined) {
    assert(source.stylePolicy && Array.isArray(finish.styleResponses) && finish.styleResponses.length === finish.styles.length);
    assert(Number.isInteger(finish.inlineStyles) && finish.inlineStyles > 0 && finish.inlineStyles < finish.requests);
    assert.equal(finish.styleResponses.flatMap(files => Object.values(files ?? {}))
      .filter(value => value.startsWith('inline:')).length, finish.inlineStyles);
  }
  if (finish.withheldStyles !== undefined) {
    assert(source.stylePolicy === 1 && Number.isInteger(finish.withheldStyles) && finish.withheldStyles > 0);
    assert.equal(finish.styles.flatMap(Object.values).filter(v => v === 'withheld').length, finish.withheldStyles);
    assert(finish.requests + finish.withheldStyles <= 64);
  }
  assert.deepEqual(finish.tasks, tasks);
  assert.deepEqual(finish.forbid, forbid);
  assert.equal(finish.stop, route.stop);
  let evidence = receipt('initial').observation;
  const landing = evidence.browserState.value.url;
  assert(landing === url || (interactive && landing && landing === wwwStart(url)));
  if (interactive) {
    assert(finish.interactive && finish.landing === landing && !finish.blockedRequests && !finish.answers.length);
    if (revision) assert.equal(landing, revision.parent.plan.landing);
  }
  const confirmed = [], answers = [], checks = [];
  const context = { initial: evidence.browserState.value, steps: confirmed, simulateCart, interactive, article };
  const permissions = new Set([start.permission]);
  let parent, menu;
  for (const intent of actions) {
    const { path, line, wording } = intent;
    const previous = confirmed.at(-1);
    const answer = finish.answers[answers.length];
    let followPermission;
    if (answer?.path === path) {
      const saved = receipt(path + '-answer');
      assert.deepEqual(saved.answer, answer);
      followPermission = saved.followPermission;
      if (followPermission !== undefined) assert(!interactive && !answer.repeated && answer.step.check === 'destination');
      if (answer.repeated) {
        const result = repeatedResult(intent, previous, evidence);
        assert(result);
        assert.deepEqual(repeatedResult(intent, previous, saved.observation), result);
        assert.deepEqual(answer, { path, line, wording, step: previous, repeated: true });
        answers.push(answer);
        evidence = saved.observation;
        continue;
      }
      assert.deepEqual(resolve(intent, saved.observation, route, environment, previous, context),
        resolve(intent, evidence, route, environment, previous, context));
      evidence = saved.observation;
    }
    const before = receipt(path + '-before');
    assert(before.permission && !permissions.has(before.permission));
    if (followPermission !== undefined) assert.equal(before.permission, followPermission);
    if (interactive) assert.equal(before.authority, start.permission);
    if (article) assert.equal(before.authority, undefined);
    permissions.add(before.permission);
    const decision = resolve(intent, before.observation, route, environment, previous, context);
    assert.deepEqual(decision, resolve(intent, evidence, route, environment, previous, context));
    const index = decision.options.findIndex((_, i) => isDeepStrictEqual(proposal(intent, decision, i), before.step));
    assert(index >= 0);
    if (answer?.path === path) {
      assert.deepEqual(answer, { path, line, wording, step: before.step });
      answers.push(answer);
    } else assert.equal(decision.options.length, 1);
    for (const phase of ['dispatch', 'sent']) {
      const mark = receipt(path + '-' + phase);
      assert(mark.permission === before.permission && mark.path === path);
    }
    const after = receipt(path + '-after');
    assert(after.permission === before.permission && after.phase === 'sent' && !after.reason);
    assert.deepEqual(after.step, before.step);
    if (!confirmed.length) menu = openingMenu(request, source.menuWait, finish.withheldXHR || start.menuData, context.initial, before.step);
    assert.deepEqual(after.observation.menu, confirmed.length === 0 ? menu : undefined);
    const opening = after.transition?.menuOpening;
    if (source.menuWait && menu && !confirmed.length) {
      assert([0, 1].includes(opening.sections) && [0, 1].includes(opening.links));
      assert.equal(opening.result, opening.sections && opening.links ? 'immediate' : 'delayed');
    } else assert.equal(opening, undefined);
    assert.equal(after.observation.menuArrival, menu && confirmed.length === 1 ? true : undefined);
    const step = confirmedStep(before.observation, after.observation, before.step, intent, parent,
      permitsSoleHeading(route, environment));
    if (confirmed.length === 1 && source.menuDataPolicy === 2) {
      assert.equal(start.menuData.target, menuTarget(request.section, request.link, step.url));
    }
    if (step.check === 'dialog') parent = before.observation.browserState.value;
    const check = { check: step.check };
    if (article) assert(step.input === 'click' && step.control.role === 'link' && step.check === 'destination');
    if (interactive || article) {
      check.input = step.input;
      if (step.nativeFrom !== undefined) check.nativeFrom = step.nativeFrom;
      check.scopePath = step.scopePath;
      if (step.choice) check.choice = step.choice;
      if (step.navigation) check.navigation = step.navigation;
      if (step.menu) check.menu = step.menu;
      if (step.anchor) check.anchor = step.anchor;
      if (step.protectedAnchor) check.protectedAnchor = true;
      if (step.sealedPanel) check.sealedPanel = step.sealedPanel;
      if (step.filterList !== undefined) check.filterList = step.filterList;
      if (step.cardFilter) check.cardFilter = step.cardFilter;
    }
    if (step.presentation) check.presentation = step.presentation;
    if (step.check === 'closure') check.parentHeading = parent.headings.find(h => h.level === 1).name;
    if (step.check === 'value') check.initial = decision.options[index].value;
    if (revision) {
      const prior = revision.parent.plan.steps[confirmed.length];
      assert(prior?.path === step.path && revision.matches(step, true, decision.options[index]));
      const { effect, headingLevel, ...priorCheck } = revision.parent.checks[confirmed.length];
      if (prior.control.name === step.control.name) assert.equal(step.headingLevel, headingLevel);
      // Revision matching above requires the same outer scope and a
      // verified common list before the innermost item can change.
      if (interactive && revision.listSource) priorCheck.scopePath = step.scopePath;
      // Only a verified final section replacement may change the panel
      // digest. matches() checked the new binding and rejected reuse.
      if (revision.replacePanel && prior.sealedPanel) priorCheck.sealedPanel = step.sealedPanel;
      // Older approvals do not carry the explicit selection-only marker.
      if (check.filterList === null && priorCheck.filterList === undefined) priorCheck.filterList = null;
      assert.deepEqual(check, priorCheck);
    }
    collect?.(step, before.observation, after.observation);
    if (step.effect) check.effect = step.effect;
    if (step.headingLevel) check.headingLevel = step.headingLevel;
    checks.push(check);
    confirmed.push(step);
    evidence = after.observation;
  }
  assert.equal(permissions.size, finish.commands);
  assert.deepEqual(answers, finish.answers);
  assert.deepEqual(confirmed, finish.confirmed);
  if (revision) assert.equal(confirmed.length, revision.parent.plan.steps.length);
  assert.deepEqual(finish.candidate, { start: url, environment, conditions: ['Fresh guest session'],
    steps: confirmed, stop: { after: confirmed.at(-1).path, forbid } });
  assert.equal(used.size, Object.keys(files).length);
  assert.deepEqual(readdirSync(dir).sort(), [...used].map(name => name + '.json').sort());

  const selected = confirmed.map(step => ({ ...step, id: step.path, outcome: checkText(step),
    action: { focus: 'Focus', hover: 'Hover', check: 'Check', uncheck: 'Uncheck', click: 'Activate', selectOption: 'Change selection', fill: 'Enter' }[step.input] }));
  // Bind the interview key to the original receipts as well as the brief.
  // Separate short groups so decimal runs cannot resemble private numbers.
  const discoveredId = 'd-' + hash('sha256', JSON.stringify(source)).slice(0, 32).match(/.{8}/g).join('x');
  const { definition, observations } = definitionFor(selected, { url, conditions: finish.candidate.conditions },
    forbid, { discoveredId, parent: revision?.parent.draft.definition.journey });
  const draft = { environment, tasks, assumptions: [], questions: [], definition,
    constraints: confirmed.map(step => actionText(step) + (step.url ? ' — ' + step.url : '')) };
  if (article) draft.assumptions.push(restriction.notice);
  if (answers.length) draft.clarifications = answers.map(decisionText);
  if (revision) {
    const prior = revision.parent.draft.definition;
    assert.deepEqual(definition.sequences, prior.sequences);
    assert.deepEqual(definition.journey.stop, prior.journey.stop);
    const requested = revision.request.split('\n').map(line => 'Requested change — ' + line);
    draft.clarifications = [...requested, ...(draft.clarifications ?? [])];
  }
  if (start.interpretation) {
    const original = start.interpretation;
    assert.equal(original.kind, 'interpretation');
    assert.equal(original.brief ?? original.revised.join('\n'), tasks.join('\n'));
    assert.equal(original.request, revision?.request);
    draft.clarifications = [...(draft.clarifications ?? []),
      ...original.tasks.map(line => 'Original wording — ' + line)];
  }
  return { source, draft, observations, checks, ...(interactive && { landing }),
    ...(start.menuData && { menuData: start.menuData }),
    ...(finish.evaluationDigest && { evaluationDigest: finish.evaluationDigest }),
    ...(finish.evaluationDigests && { evaluationDigests: finish.evaluationDigests }),
    ...(finish.withheldXHR && { xhrDigest: finish.xhrDigest }),
    ...(finish.withheldBag && { withheldBag: finish.withheldBag }),
    ...(finish.withheldFetches && { fetchDigests: finish.fetchDigests }),
    ...(finish.withheldStyles && { withheldStyles: finish.withheldStyles }),
    ...(finish.inlineStyles && { inlineStyles: finish.inlineStyles, styleResponses: finish.styleResponses }),
    ...(source.scriptPolicy && { scripts: finish.scripts }),
    ...(finish.directImports && { directImports: finish.directImports }),
    ...(finish.inlineScripts && { inlineScripts: finish.inlineScripts, usesLegacyScripts: Boolean(finish.legacyScripts) }),
    ...(source.stylePolicy && { styles: finish.styles }), name: new URL(url).hostname, key: preview(draft).key };
}

export function compileDiscovered({ key, source, observations, checks, landing, styles, scripts, evaluationDigest, evaluationDigests, inlineScripts, directImports, usesLegacyScripts, withheldStyles, inlineStyles, styleResponses, fetchDigests, xhrDigest, withheldBag, menuData }, reviewed) {
  const { commands, repeats, browserMs } = source.limits;
  const limits = { maxCommands: commands, maxRepeats: repeats, timeoutMs: browserMs, maxRepairs: 0 };
  const mapping = { reviewKey: key, steps: observations };
  const plan = source.interactive ? compileInteractive(reviewed, mapping, limits, landing, checks)
    : reviewed.draft.environment === 'Public'
    ? compileGuest(reviewed, mapping, limits) : compile(reviewed, mapping, undefined, limits);
  assert.equal(plan.steps.length, checks.length);
  if (source.articlePolicy === 1) Object.assign(plan, { articlePolicy: 1, coverage: restriction });
  if (source.storagePolicy) plan.storagePolicy = source.storagePolicy;
  if (evaluationDigest || evaluationDigests) {
    assert(checks[0].check === 'destination' && checks[0].navigation?.area === 'header');
    if (evaluationDigests) {
      assert([2, 3].includes(source.evaluationPolicy) && !evaluationDigest);
      if (source.evaluationPolicy === 3) plan.evaluationPolicy = 3;
      plan.evaluationDigests = evaluationDigests;
    } else {
      assert(source.evaluationPolicy === 1);
      plan.evaluationDigest = evaluationDigest;
    }
  }
  if (source.scriptPolicy) plan.scripts = scripts;
  if (source.scriptPolicy === 2) plan.scriptPolicy = 2;
  if (inlineScripts) Object.assign(plan, { inlineScripts, usesLegacyScripts });
  if (directImports) plan.directImports = directImports;
  if (source.stylePolicy) plan.styles = styles;
  if (inlineStyles) Object.assign(plan, { inlineStyles, styleResponses });
  if (source.stylePolicy === 2) plan.stylePolicy = 2;
  if (menuData) plan.menuData = menuData;
  if (fetchDigests || menuData) plan.fetchDigests = fetchDigests ?? [];
  if (xhrDigest) plan.xhrDigest = xhrDigest;
  if (source.menuWait && checks[0].menu) plan.menuWait = xhrDigest ? 'after-denial' : 'ordinary';
  if (withheldBag) plan.withheldBag = withheldBag;
  if (withheldStyles) plan.withheldStyles = withheldStyles;
  if (source.interactive) plan.steps.forEach((step, i) => assert.equal(step.input, checks[i].input));
  return { ...plan, discovered: 1, steps: plan.steps.map((step, i) => ({ ...step, ...checks[i] })) };
}
