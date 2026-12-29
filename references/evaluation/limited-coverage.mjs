// #355, #357 and #359. Fixed experiments in the disposable #353 guest. No operator
// switch, live transport or fallback from ordinary exploration.
function fileScope(perKind) {
  const files = perKind === 1 ? 'one script and one stylesheet' : perKind + ' scripts and ' + perKind + ' stylesheets';
  return files + ' from the site on each page. ';
}

export function limitedCoverage(perKind = 0) {
  return {
    version: 1, level: 'limited',
    ...(perKind && { firstPartyPerPage: { scripts: perKind, stylesheets: perKind } }),
    blocked: [{ resource: 'script', origin: 'external', stage: 'startingPage',
      decision: 'withheldBeforeLookup', count: 1 }],
    possiblyAffected: 'allSteps', possibleEffects: ['linkDestination', 'keyboardActivation'],
    actualImpact: 'unknown', keyboard: 'unmeasured', screenReader: 'unmeasured',
    notice: 'On the first page, the browser blocked one script from another site. It sent no request for that script. ' +
      'This could change where links go or how Enter works. The effect on any step is unknown. ' +
      (perKind ? 'The browser also checks ' + fileScope(perKind) : '') +
      'Keyboard and screen reader access were not tested.',
  };
}

// Compare the measured refusal with the reviewed scope. Neither the
// declaration fingerprint nor a previous coverage label proves a new block.
function verifyCoverage(record, steps) {
  assert.deepEqual(record.coverage, limitedCoverage());
  assert.deepEqual(record.refusal, { pages: steps + 1, denied: 1, failed: 1,
    network: 1, errors: 1, clicks: steps, anchors: steps });
  const pages = steps + 1;
  const { scripts = 0, stylesheets = 0 } = record.coverage.firstPartyPerPage ?? {};
  if (scripts) assert.deepEqual(record.firstParty, {
    documents: pages, parsed: scripts * pages, scriptLoads: scripts * pages, styleLoads: stylesheets * pages,
  });
  assert.equal(record.requests, (1 + scripts + stylesheets) * pages);
  assert.equal(record.idPauses, record.requests);
  assert.equal(record.idResponses, record.requests);
  assert.equal(record.blockedRequests, 0);
  assert(record.requests + 1 <= 64);
  for (const name of ['withheldFetches', 'fetchDigests', 'withheldStyles', 'blockedEvaluation', 'boundary']) {
    assert.equal(record[name], undefined);
  }
}

function verifyAssets(record, pages) {
  const files = limitedCoverage().firstPartyPerPage;
  if (!files) return assert.equal(record.assetDigests, undefined);
  assert(Array.isArray(record.assetDigests) && record.assetDigests.length === pages);
  for (const pin of record.assetDigests) {
    assert.deepEqual(Object.keys(pin).sort(), ['document', 'script', 'stylesheet']);
    assert.match(pin.document, /^[a-f0-9]{64}$/);
    for (const kind of ['script', 'stylesheet']) {
      const entries = pin[kind];
      assert(Array.isArray(entries) && entries.length === files[kind + 's']);
      assert.equal(new Set(entries).size, entries.length);
      for (const value of entries) assert.match(value, /^[a-f0-9]{64}$/);
    }
  }
}

export function bindCoverage(insert, edit, perKind) {
  const record = JSON.stringify(limitedCoverage(perKind));
  const model = 'function limitedCoverage() { return ' + record + '; }';
  insert('interactive', 'export async function protectInteractive', model);
  const verify = [model, verifyCoverage, verifyAssets].join('\n');
  const runner = 'skills/a11yquest-playwright/assets/journey.spec.mjs.in';
  const discovery = 'web/discovered.mjs';
  // Keep the background guard and unhandled error listener without
  // classifying a script as a fetch or supplying a fake fetch pin.
  insert('generate', "background ? line : ''", "(background || plan.coverage) ? line : ''", '');
  insert('generate', "(background ? withXHR(embed('setup-fetch.mjs')) : '')",
    "((background || plan.coverage) ? withXHR(embed('setup-fetch.mjs')) : '')", '');
  edit('web/exploration.mjs', '          ? { ...result, styles: browser.guard.styles.pins,',
    '          ? { ...result, refusalDigest: browser.guard.lab.digest, assetDigests: browser.guard.lab.assets?.pins, styles: browser.guard.styles.pins,', '');
  edit(discovery, "  const finish = receipt('finished');", [
    verify, "  const finish = receipt('finished');",
    '  assert(interactive && actions.every(action => action.kind === "link"));',
    '  assert.match(finish.refusalDigest, /^[a-f0-9]{64}$/);',
    '  verifyCoverage(finish, actions.length);',
    '  verifyAssets(finish, actions.length + 1);',
  ].join('\n'), '');
  edit(discovery, '  const draft = { environment, tasks, assumptions: [], questions: [], definition,',
    '  const draft = { environment, tasks, assumptions: [finish.coverage.notice], questions: [], definition,', '');
  edit(discovery, '  return { source, draft, observations, checks, ...(interactive && { landing }),',
    '  return { source, draft, observations, checks, coverage: finish.coverage, refusalDigest: finish.refusalDigest, ...(finish.assetDigests && { assetDigests: finish.assetDigests }), ...(interactive && { landing }),', '');
  edit(discovery, 'export function compileDiscovered({ key, source,',
    'export function compileDiscovered({ key, source, coverage, refusalDigest, assetDigests,', '');
  edit(discovery, '  assert.equal(plan.steps.length, checks.length);',
    '  Object.assign(plan, { coverage, refusalDigest, ...(assetDigests && { assetDigests }) });');
  edit('web/author.mjs', '    ...(guestMode && { guestMode }),', '    ...(plan?.coverage && { coverage: plan.coverage }),');
  edit('web/reader-handoff.mjs', 'format: guestMode ? 2 : 1,', 'format: 3,', '');
  edit('web/reader-handoff.mjs', '    ...(plan.storagePolicy && { storagePolicy: plan.storagePolicy }),',
    '    coverage: plan.coverage,');

  edit(runner, '/* fetch */      await guard.background.ready(plan.fetchDigests);',
    '/* fetch */      await guard.background.ready([]);', '');
  edit(runner, '/* interactive */      expectedURL = await guard.begin();', '      guard.lab.expect(plan.refusalDigest);');
  if (perKind) edit(runner, '      guard.lab.expect(plan.refusalDigest);', '      guard.lab.assets.expect(plan.assetDigests);');
  edit(runner, "    run.unassisted = complete ? { outcome: 'completed', confirmed } : {",
    "    run.unassisted = complete ? { outcome: 'limited', confirmed } : {", '');
  const artifacts = 'web/artifacts.mjs';
  edit(artifacts, "  files['replay.json'] = json({ plan, reader, files: Object.fromEntries(",
    "  files['coverage.json'] = json({ reviewKey: plan.reviewKey, coverage: plan.coverage, refusalDigest: plan.refusalDigest });");
  edit(artifacts, "  const filename = label + '-revision-' +", "  const filename = 'limited-' + label + '-revision-' +", '');
  edit(artifacts, "    files['README.txt'] = [", [
    "    files['README.txt'] = [",
    "      'Limited coverage exercise. Simulated pages only. Do not run against a live site.',",
    '      plan.coverage.notice,',
    "      'See coverage.json. Replay must block the same script again and verify every click and destination.',",
  ].join('\n'), '');
  edit('web/replay.mjs', '  const id = randomUUID();', [
    verify, "  assert(target === 'browser' && !reader && files['coverage.json']);",
    '  assert.deepEqual(plan.coverage, limitedCoverage());',
    '  verifyAssets(plan, plan.steps.length + 1);',
    '  assert.match(plan.refusalDigest, /^[a-f0-9]{64}$/);',
    "  assert.deepEqual(JSON.parse(read('coverage.json')), { reviewKey: plan.reviewKey,",
    '    coverage: plan.coverage, refusalDigest: plan.refusalDigest });',
    "  assert(read('journey.spec.mjs').includes('const plan = ' + JSON.stringify(plan, null, 2) + ';'));",
    "  console.error('Limited coverage exercise. The guest must verify the block and every destination again.');",
  ].join('\n'));
  edit('web/replay.mjs', "    const completed = result.unassisted.outcome === 'completed';", [
    "    assert(['limited', 'indeterminate'].includes(result.unassisted.outcome));",
    "    const completed = result.unassisted.outcome === 'limited';",
    '    if (completed) verifyCoverage(result, plan.steps.length);',
    '    if (result.coverage) assert.deepEqual(result.coverage, plan.coverage);',
  ].join('\n'), '');
  edit('web/replay.mjs', '    process.exitCode = exit;', "    if (result.coverage) console.log('Limited coverage.', result.coverage.notice);");
  const summary = 'skills/a11yquest-interview/scripts/share.mjs';
  for (const file of [summary, artifacts]) {
    edit(file, "['completed', 'indeterminate']", "['limited', 'indeterminate']", '');
  }
  edit(summary, "  const complete = result.outcome === 'completed';",
    "  const complete = result.outcome === 'limited';", '');
  edit(artifacts, "      (outcome === 'completed' ? confirmed !== length : confirmed === length)) {",
    "      (outcome === 'limited' ? confirmed !== length : confirmed === length)) {", '');
  edit(artifacts, '    reason: result.unassisted.reason };', '    coverage: result.coverage,');
  edit(artifacts, '  return { target, outcome, confirmed, unreached, channels: safe };', [
    "  if (outcome === 'limited' || attempt.coverage !== undefined) {",
    '    try { assert.deepEqual(attempt.coverage, ' + record + '); }',
    "    catch { return { target: 'browser', outcome: 'unknown' }; }",
    '  }',
    '  return { target, outcome, confirmed, unreached, channels: safe, coverage: attempt.coverage };',
  ].join('\n'), '');
  // Require a simulated transport for the separate local test worker too.
  edit(artifacts, '  const flags = [];', "  assert(process.emit('limited-worker', dir));");
}

// Include the limitation before the existing decisions, without adding
// another confirmation. Every revision in this copy uses the same trial.
export function discloseCoverage(edit, perKind) {
  const page = 'web/app.js';
  const scope = perKind ? 'It will check ' + fileScope(perKind) : '';
  edit(page, "    if (previous) work.append(el('h2', 'Your requested change'), el('p', draft.change, 'briefCopy'),",
    "    if (!state.problem) work.append(el('p', 'Limited coverage exercise. The browser must block one script on the first page. " + scope + "Clicks and destinations may differ from the full site.'));");
  edit(page, 'function resourceNotice(data) {', [
    'function resourceNotice(data) {',
    "  if (data.coverage) work.append(el('h2', 'Limited coverage'), el('p', data.coverage.notice));",
  ].join('\n'), '');
  edit(page, '    actions(...(s.canRevise ? [edit(s)] : []), exportButton(s));', '    resourceNotice(s);');
  edit(page, '    route(s, plan.lastChild);\n    resourceNotice(s);', '    route(s, plan.lastChild);', '');
  edit(page, '    const entry = button(version(s), () => {',
    "    const entry = button('Limited coverage · ' + version(s), () => {", '');
  edit(page, "    const complete = a.outcome === 'completed';", "    const complete = a.outcome === 'limited';", '');
  edit(page, "    const outcome = { completed: 'Completed',", "    const outcome = { limited: 'Limited coverage',", '');
}
