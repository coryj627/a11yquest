// #367. Configure only the disposable trialGuest copy, before review.
// Use the named-link parser and target checks without changing the public
// document transport, script policy, permission sequence or click dispatch.
import { coverageHandoff, coverageProgress, coverageScreens } from './limited-coverage.mjs';

export const restriction = Object.freeze({
  version: 1, level: 'limited', mode: 'restricted', possiblyAffected: 'allSteps',
  actualImpact: 'unknown', keyboard: 'unmeasured', screenReader: 'unmeasured',
  notice: 'Restricted mode blocks page scripts and linked stylesheets. ' +
    'The layout, available controls, link destinations and keyboard behavior may differ from the full site. ' +
    'The effect on each step is unknown. Keyboard and screen reader access were not tested.',
});

export function restrictedArticle(insert, edit) {
  const explore = 'web/exploration.mjs';
  const discover = 'web/discovered.mjs';
  const intent = 'web/intent.mjs';
  const runner = 'skills/a11yquest-playwright/assets/journey.spec.mjs.in';
  const policy = JSON.stringify(restriction);

  // A matching href and final heading alone do not prove that the browser
  // followed a link. Observe the navigation cause on each fresh guest.
  insert('public-guest', '  await restrictRequests(page, null, counts);', `  const state = await context.storageState();
  if (state.cookies.length || state.origins.length || page.url() !== 'about:blank') throw unavailable();
  const session = await context.newCDPSession(page);
  await session.send('Page.enable');
  const { frameTree } = await session.send('Page.getFrameTree');
  counts.anchorNavigations = 0;
  session.on('Page.frameRequestedNavigation', event => {
    if (event.reason !== 'anchorClick' || event.disposition !== 'currentTab' ||
        event.frameId !== frameTree.frame.id || event.url !== expected ||
        ++counts.anchorNavigations > 2) stop();
  });`);
  insert('public-guest', '      if (pending || !expected || page.url() !== expected) throw unavailable();',
    '      if (counts.blockedRequests || counts.anchorNavigations !== counts.requests - 1) throw unavailable();');

  // Both the original preview and the receipt reconstruction must derive
  // precisely two named page links. No controls, inferred search or edit.
  edit('web/workspace.mjs', "guestMode = 'interactive'", "guestMode = 'restricted'", '');
  edit('web/workspace.mjs', '      state.canRevise = Boolean(visits) && !existsSync(successor(key));',
    '      state.canRevise = false;', '');
  for (const file of [explore, discover]) edit(file, 'interactive ? url : undefined', 'url', '');
  edit(intent, '  if (interactive) {', `  const [index, article] = route.actions;
  if (interactive || environment !== 'Public' || simulateCart || route.actions.length !== 2 ||
      !route.actions.every(a => a.kind === 'link' && a.navigation?.area === 'page') ||
      !findArticle.test(article.wording) || lower(index.name) === lower(article.name)) {
    return { problem: 'wording', problemLine: 1 };
  }
  {`, '');
  edit(explore, '      if (!route.problem) Object.assign(route, capability(',
    "      if (revision || interpretation || unsafeGuestAction(new URL(url).pathname)) route.problem = 'permission';");
  edit(explore, '    if (interactive) {', '    {', '');
  edit(intent, '  if (context?.interactive) {', "  if (intent.navigation?.area === 'page') {", '');
  edit(explore, '    const counts = { requests: 0, blockedRequests: 0 };',
    '    mode.coverage = ' + policy + ';');
  edit(discover, "  const finish = receipt('finished');", `  const finish = receipt('finished');
  assert(!revision && !interactive && !start.interpretation && !finish.answers.length);
  assert.equal(finish.anchorNavigations, 2);
  assert.equal(finish.commands, 3);
  assert.equal(finish.requests, 3);
  assert.equal(finish.blockedRequests, 0);
  for (const item of [start, source, finish]) assert.deepEqual(item.coverage, ${policy});`, '');
  edit(discover, '    if (interactive) {\n      check.input = step.input;', `    {
      assert(step.input === 'click' && step.check === 'destination' && step.control.role === 'link');
      check.input = step.input;`, '');
  edit(discover, '  const draft = { environment, tasks, assumptions: [],',
    '  const draft = { environment, tasks, assumptions: [finish.coverage.notice],', '');
  edit(discover, '  assert.equal(plan.steps.length, checks.length);', '  plan.coverage = source.coverage;');

  // Reuse the rendered scope and competing-control check on the extracted
  // page. Only the link checker travels. Keep the ordinary restricted
  // prepareAction, exact URL, single heading, network and grant checks.
  insert('generate', "  const pageLink = interactive && plan.steps.some(step => step.navigation?.area === 'page');",
    `  assert(plan.guestPolicy === 1 && plan.discovered === 1 && plan.steps.length === 2);
  assert.deepEqual(plan.coverage, ${policy});
  for (const step of plan.steps) {
    assert.deepEqual(step.navigation, { area: 'page' });
    assert(Array.isArray(step.scopePath) && step.check === 'destination' && step.shows.role === 'heading');
    assert(!unsafeGuestAction(step.control.name) && !unsafeGuestAction(new URL(step.url).pathname));
  }
  const pageLink = true;`, '');
  insert('generate', '  const discovered = plan.discovered === 1;', `  network += '\\nconst observedContainers = ' + JSON.stringify(observedContainers) + ';\\n';
  network += 'const choiceRoles = new Set(' + JSON.stringify([...choiceRoles]) + ');\\n';
  const linkTarget = withPanel(withDismiss(interactiveTarget.toString()))
    .replace(/^\\/\\* (modal|choice) \\*\\/.*\\n/gm, '');
  network += [withSections(navigationCandidate.toString()), linkTarget].join('\\n');`);
  edit(runner, '        const target = discoveredTarget(page, scope, step, byRole);',
    '        const target = await interactiveTarget(page, step, byRole, observedContainers);', '');
  edit(runner, '    events: [], commandCount: 0, blockedRequests: 0,', '    coverage: plan.coverage,');
  edit(runner, '/* public */      guard.confirm();', `      if (run.blockedRequests || run.requests !== run.commandCount) throw new Error('Unexpected request.');`);
  edit(runner, "    run.unassisted = complete ? { outcome: 'completed', confirmed } : {",
    "    run.unassisted = complete ? { outcome: 'limited', confirmed } : {", '');
  bindWarning(edit, policy);
}

function bindWarning(edit, policy) {
  coverageHandoff(edit);
  coverageProgress(edit);
  coverageScreens(edit);
  edit('web/app.js', "    work.append(el('p', 'Open this page once as a signed-out guest.",
    "    resourceNotice(state);\n    work.append(el('h2', 'Steps to try'), list(state.remaining.map(requirement), true));");
  edit('web/app.js', "    const action = el('section', '', 'nextAction');", '    resourceNotice(state);');
  const artifacts = 'web/artifacts.mjs';
  edit(artifacts, "  const filename = label + '-revision-' +", "  const filename = 'limited-' + label + '-revision-' +", '');
  edit(artifacts, "  files['replay.json'] = json({ plan, reader, files: Object.fromEntries(",
    "  files['coverage.json'] = json({ reviewKey: plan.reviewKey, coverage: plan.coverage });");
  edit(artifacts, "      'Review the source and authorize the visit before replay.",
    "      'Limited coverage. ' + plan.coverage.notice,");
  edit('web/replay.mjs', '  const id = randomUUID();', `  assert(target === 'browser' && !reader && plan.guestPolicy === 1 && files['coverage.json']);
  assert.deepEqual(plan.coverage, ${policy});
  assert.deepEqual(JSON.parse(read('coverage.json')), { reviewKey: plan.reviewKey, coverage: plan.coverage });
  assert(read('journey.spec.mjs').includes('const plan = ' + JSON.stringify(plan, null, 2) + ';'));
  console.error('Limited coverage.', plan.coverage.notice);`);
  edit('web/replay.mjs', "    const completed = result.unassisted.outcome === 'completed';", `    assert.deepEqual(result.coverage, plan.coverage);
    assert(['limited', 'indeterminate'].includes(result.unassisted.outcome));
    const completed = result.unassisted.outcome === 'limited';
    if (completed) assert(result.requests === 3 && !result.blockedRequests &&
      result.commandCount === 3 && result.anchorNavigations === 2);`, '');
}
