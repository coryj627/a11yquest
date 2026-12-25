import assert from 'node:assert/strict';
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { start, simulateDocuments, transport } from '../playwright/document-transport.mjs';
import { extract, replayExtraction, replayResult } from '../playwright/zip.mjs';
import { digest } from './deployed-assets.mjs';
import { firstVisitTrial, observedTrial, pairedTrial, stopAtFirstScript } from './first-visit.mjs';
import { trialGuest } from './guest-trial.mjs';
import { brief, child, file, mixedCaller, pairBuild, path, preloadBuild, registration, row, second, startup } from './module-fixture.mjs';

const css = '/base.css';
const address = input => digest(new URL(input, start).href);
const expected = { documents: 2, declared: 4, sheets: 1, candidates: 2, children: 1 };

function deployment() {
  const site = pairBuild();
  site.article = '<style>@media (width:1100px){h1{display:none}}</style>' + site.article;
  site.body = site.body.replace('<body>', '<link rel="stylesheet" href="' + css + '"><body>');
  site.scripts[css] = file('nav { display: block }');
  site.scripts[css].headers['content-type'] = 'text/css';
  site.scripts[css].fields['content-type'] = ['text/css'];
  // One startup script has ordinary media with no disposition.
  site.scripts['/start.js'].body = 'if(innerWidth===1050){}else ' + site.scripts['/start.js'].body;
  delete site.scripts['/start.js'].headers['content-disposition'];
  delete site.scripts['/start.js'].fields['content-disposition'];
  return site;
}

async function visit(t, create, site) {
  const net = Object.assign(transport(t.mock), structuredClone(site));
  const app = create(t);
  let counts;
  const watch = (_, c) => { counts = c; };
  process.once('trial-assets', watch);
  t.after(() => process.off('trial-assets', watch));
  const plan = await app('explorepreview', brief);
  assert.deepEqual(net.lookups, []);
  const result = await app('exploreallow', { token: plan.token });
  await assert.rejects(app('exploreallow', { token: plan.token }));
  const trace = counts?.firstVisit;
  t.diagnostic(JSON.stringify({ status: result.status, boundary: result.boundary,
    reason: result.reason, source: result.scriptSourceRule, requests: net.requests, trace }));
  return { app, result, trace, net, counts };
}

async function approve(t, create, site, selected = child, candidates = 2) {
  const { app, result, net, trace } = await visit(t, create, site);
  assert.equal(result.status, 'complete');
  assert.deepEqual(trace, { ...expected, candidates });
  assert.equal(result.confirmed[0].navigation.area, 'header');
  assert.deepEqual(net.requests.slice().sort(), ['/', ...startup, css, selected, '/article'].sort());
  const saved = await app('approve', { token: result.approve });
  let pin;
  return async () => {
    const archive = await app('export', saved);
    pin ??= archive.sha256;
    assert.equal(archive.sha256, pin);
    const { cwd, contents } = await extract(t, app, archive);
    assert.doesNotMatch(contents.toString(), /guide\.js|other\.js|runtime\.js|base\.css|t\.A\(52\)|season\.js|sessionStorage\.variant/);
    const { plan } = JSON.parse(readFileSync(join(cwd, 'replay.json')));
    assert.equal(plan.scripts.length, 2);
    assert.equal(Object.keys(plan.scripts[0]).length, 6);
    assert.equal(Object.keys(plan.scripts[1]).length, 1);
    for (const src of [...startup, selected]) assert.ok(plan.scripts[0][address(src)]);
    assert.equal(plan.scripts[0][address(second)], undefined);
    assert.deepEqual(Object.keys(plan.styleResponses[0]), [address(css)]);
    return { cwd, plan };
  };
}

function simulate(cwd, site, width = 1280) {
  simulateDocuments(cwd, site.body, site.article, false, {}, site.scripts, { width, height: 640 });
  return replayExtraction(cwd);
}

test('first visit has no release inventory and the ZIP repeats its actual selection', async t => {
  const create = await trialGuest(t, firstVisitTrial);
  const site = deployment();
  const fresh = await approve(t, create, site);
  const { cwd } = await fresh();
  const run = await simulate(cwd, site);
  assert.equal(run.unassisted.outcome, 'completed');
  assert.equal(run.unassisted.confirmed.length, 1);
  assert.deepEqual(run.firstVisit, expected);
  assert.deepEqual(run.handoffs.slice().sort(), ['/', ...startup, css, child, '/article'].map(address).sort());
});

test('a new deployment can establish a different first-use baseline without changing the guard', async t => {
  const create = await trialGuest(t, firstVisitTrial);
  const site = deployment();
  const source = 'static/autumn/chunks/season.js';
  const target = '/_next/' + source;
  const scripts = site.scripts;
  scripts['/table.js'] = file(registration('65,' + row(source, 89)));
  scripts['/caller.js'] = file(registration('41,t=>{t.A(65)}'));
  scripts[target] = file(scripts[child].body.replace('73,', '89,'));
  delete scripts[child];
  delete scripts[second];
  const { cwd, plan } = await (await approve(t, create, site, target, 1))();
  assert.equal(plan.scripts[0][address(child)], undefined);
  const run = await simulate(cwd, site);
  assert.equal(run.unassisted.outcome, 'completed');
  assert.deepEqual(run.firstVisit, { ...expected, candidates: 1 });
});

async function refused(cwd, site, width) {
  await assert.rejects(simulate(cwd, site, width), { code: 1, stdout: /^indeterminate / });
  const replay = replayResult(cwd);
  assert.deepEqual(replay.unassisted.confirmed, []);
  return replay;
}

test('an initial same-ID substitution can be accepted, but the resulting ZIPs cannot exchange files', async t => {
  const create = await trialGuest(t, firstVisitTrial);
  const original = deployment();
  const changed = deployment();
  // The altered child writes disposable state and creates exactly the same link.
  changed.scripts[child].body = changed.scripts[child].body.replace('const a =', 'sessionStorage.variant = "changed"; const a =');
  const pins = [];
  for (const [site, other] of [[original, changed], [changed, original]]) await t.test(
    site === original ? 'original first' : 'changed first', async t => {
      const fresh = await approve(t, create, site);
      const { cwd, plan } = await fresh();
      pins.push(structuredClone(plan.scripts));
      const pass = await simulate(cwd, site);
      assert.equal(pass.unassisted.outcome, 'completed');
      assert.deepEqual(pass.firstVisit, expected);
      const rejected = await refused((await fresh()).cwd, other);
      assert.equal(rejected.scriptSha256, pass.scriptSha256);
      assert.equal(rejected.scriptRule, 'response');
      assert.equal(rejected.firstVisit.children, 0);
      assert.ok(!rejected.handoffs.includes(address(child)));
      assert.equal(rejected.firstVisit.declared, 4);
      assert.equal(rejected.requests, 7);
    });
  assert.notEqual(pins[0][0][address(child)], pins[1][0][address(child)]);
  for (const pages of pins) delete pages[0][address(child)];
  assert.deepEqual(pins[0], pins[1]);
});

test('replay rejects changed inputs and verifies the rendered outcome even with identical bytes', async t => {
  const create = await trialGuest(t, firstVisitTrial);
  const fresh = await approve(t, create, deployment());
  for (const [mode, vary, width] of [
    ['document', s => { s.body += '<script>void 0</script>'; }],
    ['startup', s => { s.scripts['/runtime.js'].body += '\n'; }],
    ['mapping', s => { s.scripts['/table.js'].body += '\n'; }],
    ['plain script', s => { s.scripts['/start.js'].body += '\n'; }],
    ['stylesheet', s => { s.scripts[css].body += '\n'; }],
    ['disposition', s => {
      s.scripts[child].headers['content-disposition'] = 'INLINE';
      s.scripts[child].fields['content-disposition'] = ['INLINE'];
    }],
    ['media', s => {
      s.scripts[child].headers['content-type'] = 'application/javascript';
      s.scripts[child].fields['content-type'] = ['application/javascript'];
    }],
    ['missing file', () => {}, 1050],
    ['alternate', () => {}, 800],
    ['new address', () => {}, 500],
    ['destination', s => { s.article += ' '; }],
    ['hidden heading', () => {}, 1100],
  ]) await t.test(mode, async t => {
    const { cwd } = await fresh();
    const site = deployment();
    vary(site);
    const run = await refused(cwd, site, width);
    const trace = run.firstVisit;
    t.diagnostic(JSON.stringify({ mode, rule: run.scriptRule, requests: run.requests,
      boundary: run.boundary, reason: run.unassisted.reason, trace }));
    const changed = { document: '/', startup: '/runtime.js', mapping: '/table.js', 'plain script': '/start.js',
      stylesheet: css, media: child, disposition: child, 'missing file': child, alternate: second, 'new address': '/other.js', destination: '/article' };
    if (changed[mode]) assert.ok(!run.handoffs.includes(address(changed[mode])));
    if (mode === 'hidden heading') {
      assert.deepEqual(trace, expected);
      assert.equal(run.unassisted.reason, 'outcome');
    } else if (mode === 'destination') {
      assert.equal(run.scriptRule, 'response');
      assert.equal(trace.children, 1);
      assert.equal(trace.documents, 1);
    } else {
      assert.equal(trace.children, 0);
      if (mode === 'document') assert.equal(trace.documents, 0);
      if (mode === 'stylesheet') {
        assert.equal(trace.sheets, 0);
        assert.equal(run.boundary, 'styleChanged');
      } else if (width) {
        assert.equal(run.scriptRule, mode === 'missing file' ? 'missing' : 'address');
        assert.equal(run.requests, 6);
      } else {
        assert.equal(run.scriptRule, 'response');
        if (mode !== 'media' && mode !== 'disposition') assert.ok(trace.declared < 4);
      }
    }
  });
  const { cwd } = await fresh();
  appendFileSync(join(cwd, 'journey.spec.mjs'), '\n');
  await assert.rejects(simulate(cwd, deployment()), /AssertionError/);
  assert.equal(existsSync(join(cwd, 'runs')), false);
});

test('no inventory does not grant arbitrary first-use delivery', async t => {
  const create = await trialGuest(t, firstVisitTrial);
  for (const [name, vary] of [
    ['private DNS', s => { s.answers = ['127.0.0.1']; }],
    ['unverified peer', s => { s.authorized = false; }],
    ['other origin', s => { s.body = s.body.replace('/runtime.js', 'https://other.example.org/runtime.js'); }],
    ['unrelated caller', s => { s.scripts['/start.js'] = file('insert("' + child + '")'); }],
    ['preload', s => { s.body = s.body.replace('<body>', '<link rel="preload" as="script" href="' + child + '"><body>'); }],
    ['ambiguous', s => { s.scripts['/table.js'] = file(registration('52,' + row(path, 73) + ',53,' + row(path, 74))); }],
    ['unresolved alternatives', s => {
      const others = Array.from({ length: 14 }, (_, i) => 't.A(' + (100 + i) + ')').join(';');
      s.scripts['/caller.js'] = file(registration('41,t=>{if(false){' + others + '}if(innerWidth)t.A(52);else t.A(53)}'));
    }],
    ['computed alternatives', s => { s.scripts['/caller.js'] = mixedCaller(); }],
    ['substituted request', s => {
      s.scripts['/runtime.js'].body = s.scripts['/runtime.js'].body.replace('base + input', JSON.stringify(second));
    }],
    ['wrong registration', s => { s.scripts[child].body = registration('74,()=>{}'); }],
    ['wrong disposition', s => {
      s.scripts[child].headers['content-disposition'] = 'attachment';
      s.scripts[child].fields['content-disposition'] = ['attachment'];
    }],
    ['no link', s => { s.scripts[child].body = registration('73,()=>{}'); }],
    ['wrong heading', s => { s.article = '<h1>Elsewhere</h1>'; }],
    ['extra sheet', s => {
      s.scripts[child].body = registration(`73,()=>{
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = '/unlisted.css';
        document.head.appendChild(link);
      }`);
    }],
    ['outside navigation', s => {
      s.scripts[child].body = registration('73,()=>{location.assign("https://other.example.org/leave")}');
    }],
  ]) await t.test(name, async t => {
    const site = deployment();
    vary(site);
    const { result, trace, net } = await visit(t, create, site);
    assert.equal(result.status, 'interrupted');
    assert.equal(result.approve, undefined);
    assert.deepEqual(result.confirmed, []);
    assert.equal(net.requests.includes(second), false);
    assert.equal(net.requests.includes('/article'), name === 'wrong heading');
    const delivered = ['no link', 'wrong heading', 'extra sheet', 'outside navigation'].includes(name);
    assert.equal(net.requests.includes(child), delivered || ['wrong registration', 'wrong disposition'].includes(name));
    assert.equal(trace.children, delivered ? 1 : 0);
    assert.ok(!net.requests.includes('/unlisted.css') && !net.requests.includes('/leave'));
    if (name === 'extra sheet') assert.equal(result.boundary, 'styleChanged');
    if (name === 'outside navigation') assert.equal(result.boundary, 'origin');
    if (name === 'private DNS' || name === 'unverified peer') assert.deepEqual(net.requests, []);
    if (name === 'other origin') assert.ok(net.lookups.every(host => host === new URL(start).hostname + '.'));
  });
});

test('observed call must independently match even when the requested file is identical', async t => {
  const site = deployment();
  site.scripts['/caller.js'] = mixedCaller();
  const create = await trialGuest(t, observedTrial);
  const fresh = await approve(t, create, site);
  for (const mode of ['matching', 'computed', 'alternate', 'changed caller', 'changed child', 'restored']) {
    const { cwd } = await fresh();
    const copy = structuredClone(site);
    if (mode === 'matching' || mode === 'restored') {
      const replay = await simulate(cwd, copy);
      assert.equal(replay.unassisted.outcome, 'completed');
      assert.equal(replay.unresolvedCalls, 14);
      assert.equal(replay.moduleStage, 'handoff');
      assert.equal(replay.requestedModule, address(child));
      assert.deepEqual(replay.firstVisit, expected);
      continue;
    }
    if (mode === 'changed caller') copy.scripts['/caller.js'] = mixedCaller(13);
    if (mode === 'changed child') copy.scripts[child].body += '\n';
    const width = mode === 'computed' ? 1150 : mode === 'alternate' ? 800 : 1280;
    const rejected = await refused(cwd, copy, width);
    assert.equal(rejected.firstVisit.children, 0);
    assert.ok(!rejected.handoffs.includes(address(child)));
    if (mode === 'computed') {
      assert.equal(rejected.requests, 6);
      assert.equal(rejected.unresolvedCalls, 14);
      assert.equal(rejected.requestedModule, address(child));
      assert.equal(rejected.boundary, 'unverified');
      assert.equal(rejected.moduleStage, 'caller');
      assert.equal(rejected.moduleOrigin, 'externalScript');
      assert.equal(rejected.moduleStack, true);
      assert.equal(rejected.firstVisit.candidates, undefined);
    } else if (mode === 'alternate') {
      assert.equal(rejected.scriptRule, 'address');
      assert.equal(rejected.requests, 6);
    } else assert.equal(rejected.scriptRule, 'response');
  }
});

test('the startup probe refuses every external script, including a declared parser request', async t => {
  const create = await trialGuest(t, insert => { observedTrial(insert); stopAtFirstScript(insert); });
  for (const mode of ['tag', 'preload', 'preload only']) await t.test(mode, async t => {
    const preload = mode !== 'tag';
    const declared = mode !== 'preload only';
    const site = deployment();
    site.body = '<!doctype html><link rel="stylesheet" href="/base.css">' +
      (preload ? '<link rel="preload" as="script" href="/runtime.js">' : '') +
      (declared ? '<script src="/runtime.js"></script>' : '');
    const { result, net, counts, trace } = await visit(t, create, site);
    assert.equal(result.status, 'interrupted');
    assert.equal(result.resource, 'script');
    assert.equal(result.approve, undefined);
    assert.equal(trace.declared + trace.children, 0);
    assert.deepEqual(result.confirmed, []);
    assert(net.requests.every(p => p === '/' || p === css));
    const hint = counts.startupHint;
    if (preload) assert.equal(hint.initiator, 'preload');
    else assert(['parser', 'unknown'].includes(hint.initiator));
    assert.equal(hint.source, declared ? 'declared' : 'preload');
    assert.equal(hint.tags, Number(declared));
    assert.equal(hint.preloads, Number(preload));
  });
});

test('a preload and missing parser attribution stop before a read with distinct evidence', async t => {
  for (const origin of ['preload', 'unknown']) await t.test(origin, async t => {
    const create = await trialGuest(t, insert => {
      observedTrial(insert);
      // Drop only the source hint. Preserve the real browser request and ID.
      if (origin === 'unknown') insert('script-initiator', '    const { url, stack } = initiator;',
        "    if (request.url.endsWith('/runtime.js')) return;");
    });
    const site = deployment();
    if (origin === 'preload') site.body = site.body.replace('<body>',
      '<link rel="preload" as="script" href="/runtime.js"><body>');
    const { net, result, trace, counts } = await visit(t, create, site);
    assert.equal(result.status, 'interrupted');
    assert.equal(result.boundary, 'unverified');
    assert.equal(result.resource, 'script');
    assert.equal(result.approve, undefined);
    assert.deepEqual(result.confirmed, []);
    assert.equal(counts.moduleStage, 'request');
    assert.equal(counts.moduleOrigin, origin);
    assert.equal(counts.moduleStack, false);
    assert.equal(trace.children, 0);
    assert.equal(net.requests.includes('/runtime.js'), false);
    assert.equal(net.requests.includes('/article'), false);
  });
});

test('only checked stylesheet dispositions can enter the observed header trial', async t => {
  function withField(value) {
    const site = deployment();
    const sheet = site.scripts[css];
    if (value === undefined) {
      delete sheet.headers['content-disposition'];
      delete sheet.fields['content-disposition'];
    } else {
      sheet.headers['content-disposition'] = value;
      sheet.fields['content-disposition'] = [value];
    }
    return site;
  }

  const named = 'inline; filename="base.css"';
  const control = await trialGuest(t, firstVisitTrial);
  const original = await visit(t, control, withField(named));
  assert.equal(original.result.boundary, 'response');
  assert.equal(original.result.resource, 'stylesheet');
  assert.equal(original.result.responseRule, undefined);
  assert.equal(original.trace.sheets, 0);
  assert.equal(original.result.approve, undefined);

  const create = await trialGuest(t, observedTrial);
  for (const value of [undefined, 'inline; filename=other.css', 'attachment', named + '; a=b', 'duplicate']) {
    const site = withField(value === 'duplicate' ? named : value);
    if (value === 'duplicate') site.scripts[css].fields['content-disposition'].push(named);
    const { result, trace } = await visit(t, create, site);
    assert.equal(result.status, 'interrupted');
    assert.equal(result.boundary, 'response');
    assert.equal(result.resource, 'stylesheet');
    assert.equal(trace.sheets, 0);
    assert.equal(result.approve, undefined);
    assert.deepEqual(result.confirmed, []);
  }

  for (const [value, changed] of [[named, 'inline; filename=base.css'], ['INLINE', 'inline']]) {
    const site = withField(value);
    const fresh = await approve(t, create, site);
    const { cwd } = await fresh();
    const matching = await simulate(cwd, site);
    assert.equal(matching.unassisted.outcome, 'completed');
    assert.equal(matching.namedSheets, value === named ? 1 : undefined);
    const rejected = await refused((await fresh()).cwd, withField(changed));
    assert.equal(rejected.boundary, 'styleChanged');
    assert.equal(rejected.firstVisit.sheets, 0);
    assert.ok(!rejected.handoffs.includes(address(css)));
  }
});

test('a verified first module cannot request another insertion', async t => {
  const create = await trialGuest(t, observedTrial);
  const site = deployment();
  site.scripts[child].body = site.scripts[child].body.replace('const a =', 'insert("' + second + '"); const a =');
  const { net, result, trace, counts } = await visit(t, create, site);
  assert.equal(result.status, 'interrupted');
  assert.equal(result.approve, undefined);
  assert.deepEqual(result.confirmed, []);
  assert.equal(trace.children, 1);
  assert.equal(counts.moduleStage, 'handoff');
  assert.equal(counts.additionalScript, 'other');
  assert.equal(net.requests.includes(second), false);
  assert.equal(net.requests.includes('/article'), false);
});

test('unresolved alternatives never authorize an unverified request', async t => {
  const create = await trialGuest(t, observedTrial);
  for (const mode of ['computed first', 'substituted file', 'shared address', 'extra call', 'wrong registration']) {
    await t.test(mode, async t => {
      const site = deployment();
      const files = site.scripts;
      files['/caller.js'] = mixedCaller(mode === 'extra call' ? 31 : 14);
      if (mode === 'computed first') files['/caller.js'].body = files['/caller.js'].body.replace('===1150', '>=1000');
      if (mode === 'substituted file') files['/runtime.js'].body =
        files['/runtime.js'].body.replace('base + input', JSON.stringify(second));
      if (mode === 'shared address') files['/table.js'].body = files['/table.js'].body.replace('other.js', 'guide.js');
      if (mode === 'wrong registration') files[child].body = registration('74,()=>{}');
      const { net, result, trace, counts } = await visit(t, create, site);
      if (mode === 'wrong registration') assert.equal(counts.moduleStage, 'registration');
      assert.equal(result.status, 'interrupted');
      assert.equal(result.approve, undefined);
      assert.deepEqual(result.confirmed, []);
      assert.equal(trace.children, 0);
      assert.equal(net.requests.includes('/article'), false);
      assert.equal(net.requests.includes(child), mode === 'wrong registration');
      assert.equal(net.requests.includes(second), false);
    });
  }
});

test('a paired preload can start the app but never establish a dynamic mapping', async t => {
  const previous = await trialGuest(t, observedTrial);
  const control = await visit(t, previous, preloadBuild());
  assert.equal(control.result.status, 'interrupted');
  assert.equal(control.counts.moduleOrigin, 'preload');
  assert.equal(control.net.requests.includes('/start.js'), false);
  const create = await trialGuest(t, pairedTrial);
  for (const path of ['/start.js', '/runtime.js', '/table.js', '/caller.js']) await t.test(path, async t => {
    const { net, result, trace, counts } = await visit(t, create, preloadBuild(path));
    assert.equal(counts.pairedStage, 'handoff');
    assert.equal(counts.preloadReceived, true);
    assert.equal(counts.candidateCount, 2);
    const stages = { '/start.js': 'mapped', '/runtime.js': 'preloadAtLoader',
      '/table.js': 'preloadAtTable', '/caller.js': 'preloadAtCaller' };
    assert.equal(counts.mappingStage, stages[path]);
    assert.equal(net.requests.filter(request => request === path).length, 1);
    assert.equal(trace.declared, 4);
    if (path === '/start.js') {
      assert.equal(result.status, 'complete');
      assert.equal(trace.children, 1);
      assert.equal(result.confirmed.length, 1);
    } else {
      assert.equal(result.status, 'interrupted');
      assert.equal(result.approve, undefined);
      assert.deepEqual(result.confirmed, []);
      assert.equal(counts.moduleStage, 'caller');
      assert.equal(trace.children, 0);
      assert.equal(net.requests.includes(child), false);
      assert.equal(net.requests.includes('/article'), false);
    }
  });
});

test('a paired preload requires one literal hint and one eligible original tag', async t => {
  const create = await trialGuest(t, pairedTrial);
  const tag = '<script src="/start.js"></script>';
  const hint = '<link rel="preload" as="script" href="/start.js">';
  for (const [mode, before, after] of [
    ['missing', tag, ''],
    ['duplicate', tag, tag + tag],
    ['inactive', tag, '<template>' + tag + '</template>'],
    ['alias', tag, tag + tag.replace('/start.js', '/./start.js')],
    ['different file', tag, tag.replace('/start.js', '/elsewhere.js')],
    ['module', tag, '<script type="module" src="/start.js"></script>'],
    ['duplicate hint', hint, hint + hint],
    ['hint with alias', hint, hint.replace('/start.js', '/./start.js')],
    ['extra preload', hint, hint + hint.replace('/start.js', '/runtime.js')],
    ['unmatched rel', hint, hint.replace('rel="preload"', 'rel="preload alternate"')],
  ]) await t.test(mode, async t => {
    const site = preloadBuild();
    site.body = site.body.replace(before, after);
    const { net, result, trace, counts } = await visit(t, create, site);
    assert.equal(result.status, 'interrupted');
    assert.equal(result.approve, undefined);
    assert.deepEqual(result.confirmed, []);
    assert.equal(counts.pairedStage, undefined);
    assert.equal(counts.preloadReceived, undefined);
    const rules = { duplicate: 'tagCount', alias: 'tagCount', module: 'tag',
      'duplicate hint': 'hintCount', 'hint with alias': 'hint', 'unmatched rel': 'hint' };
    if (rules[mode]) assert.equal(counts.preloadStop, rules[mode]);
    assert.equal(trace.children, 0);
    for (const url of ['/start.js', '/elsewhere.js', child, '/article']) assert(!net.requests.includes(url));
  });
});

test('paired preload cannot fall back to parser attribution or an unchecked response', async t => {
  for (const mode of ['parser', 'no disposition']) await t.test(mode, async t => {
    const create = await trialGuest(t, insert => {
      pairedTrial(insert);
      // Keep the same HTML, Chromium request identity and files. Change
      // only the attribution reported to the observer in this control.
      if (mode === 'parser') insert('script-initiator',
        "    if (request.isLinkPreload === true || initiator.type === 'preload') {",
        "    if (request.url.endsWith('/start.js')) { entry.reason = 'parser'; return; }");
    });
    const site = preloadBuild();
    if (mode === 'no disposition') {
      delete site.scripts['/start.js'].headers['content-disposition'];
      delete site.scripts['/start.js'].fields['content-disposition'];
    }
    const { net, result, counts } = await visit(t, create, site);
    assert.equal(result.status, 'interrupted');
    assert.equal(result.approve, undefined);
    assert.deepEqual(result.confirmed, []);
    assert.equal(net.requests.includes('/start.js'), mode === 'no disposition');
    assert.equal(counts.preloadStop, mode === 'parser' ? 'missingAttribution' : 'response');
    assert.equal(counts.preloadReceived, undefined);
    assert(!counts.handoffs.includes(address('/start.js')));
    assert(!net.requests.includes(child));
  });
});

test('fresh ZIPs recheck the paired preload, selected module and destination', async t => {
  const create = await trialGuest(t, pairedTrial);
  const visitSite = preloadBuild();
  visitSite.article = '<style>@media (width:1100px){h1{display:none}}</style>' + visitSite.article;
  const { app, result, counts } = await visit(t, create, visitSite);
  assert.equal(result.status, 'complete');
  assert.equal(counts.pairedStage, 'handoff');
  assert.equal(result.confirmed[0].navigation.area, 'header');
  const saved = await app('approve', { token: result.approve });
  let pin;
  for (const mode of ['matching', 'markup', 'preloaded bytes', 'module', 'wrong destination', 'hidden', 'restored']) {
    const archive = await app('export', saved);
    pin ??= archive.sha256;
    assert.equal(archive.sha256, pin);
    const { cwd } = await extract(t, app, archive);
    const copy = structuredClone(visitSite);
    if (mode === 'matching' || mode === 'restored') {
      const replay = await simulate(cwd, copy);
      assert.equal(replay.unassisted.outcome, 'completed');
      assert.equal(replay.unassisted.confirmed.length, 1);
      assert.equal(replay.pairedStage, 'handoff');
      assert.equal(replay.preloadReceived, true);
      assert.equal(replay.mappingStage, 'mapped');
      assert.equal(replay.firstVisit.children, 1);
      assert.deepEqual(replay.handoffs.slice().sort(), counts.handoffs.slice().sort());
      continue;
    }
    if (mode === 'hidden') {
      const blocked = await refused(cwd, copy, 1100);
      assert.equal(blocked.unassisted.reason, 'outcome');
      assert.deepEqual(blocked.handoffs.slice().sort(), counts.handoffs.slice().sort());
      continue;
    }
    if (mode === 'markup') copy.body = pairBuild().body;
    if (mode === 'preloaded bytes') copy.scripts['/start.js'].body += '\n';
    if (mode === 'module') copy.scripts[child].body += '\n';
    if (mode === 'wrong destination') copy.article = '<h1>Another destination</h1>';
    const blocked = await refused(cwd, copy);
    assert.equal(blocked.scriptRule, 'response');
    if (mode === 'preloaded bytes') {
      assert.equal(blocked.pairedStage, 'source');
      assert.equal(blocked.preloadReceived, undefined);
    }
    const changed = { markup: '/', 'preloaded bytes': '/start.js', module: child, 'wrong destination': '/article' };
    assert(!blocked.handoffs.includes(address(changed[mode])));
  }
});
