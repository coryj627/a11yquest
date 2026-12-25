// #279. No external traffic. Repeat with A11YQUEST_TEST_SECCOMP for a
// new network-disconnected container per authoring visit and ZIP.
import assert from 'node:assert/strict';
import { appendFileSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { chromium } from '../ilts-04/node_modules/@playwright/test/index.mjs';
import { simulateDocuments, start, transport } from '../playwright/document-transport.mjs';
import { extract, replayExtraction, replayResult } from '../playwright/zip.mjs';
import { digest } from './deployed-assets.mjs';
import { concurrentTrial, pairedTrial } from './first-visit.mjs';
import { trialGuest } from './guest-trial.mjs';
import { boundLauncher } from './isolated-launch.mjs';
import { brief, file, preloadBuild, registration, row, startup } from './module-fixture.mjs';

const key = path => digest(new URL(path, start).href);
const paths = Array.from({ length: 7 }, (_, i) => '/_next/static/release/chunks/part-' + i + '.js');

function fixture(n) {
  const site = preloadBuild();
  const members = paths.slice(0, n);
  const table = members.map((path, i) => (52 + i) + ',' + row(path.slice(7), 73 + i));
  const calls = members.map((_, i) => '()=>t.A(' + (52 + i) + ')');
  site.scripts['/table.js'] = file(registration(table.join(',')));
  site.scripts['/caller.js'] = file(registration(`41,t=>{
    const calls = [${calls}];
    if (innerWidth === 900) calls.reverse();
    if (innerWidth === 910) calls.pop();
    if (innerWidth === 960) { calls[0]().then(calls[1]); return; }
    if (innerWidth === 950) calls.push(() => insert("${paths[6]}"));
    if (innerWidth === 920) calls[2] = () => t.A(50 + 4);
    for (const call of calls) call();
  }`));
  site.scripts['/start.js'] = file(`
    const ready = new Set();
    function reveal(id) {
      ready.add(id);
      if (ready.size !== ${n}) return;
      const a = document.createElement("a");
      a.href = "/article";
      a.textContent = "Field guides";
      if (innerWidth === 930) a.onclick = e => { e.preventDefault(); location.assign("/other") };
      document.querySelector("nav").appendChild(a);
    }
    tools.r(41);
  `);
  for (const [i, path] of members.entries()) {
    site.scripts[path] = file(registration((73 + i) + ',()=>reveal(' + (73 + i) + ')'));
  }
  site.article = '<style>@media(width:940px){h1{display:none}}</style><h1>Field guides</h1>';
  return site;
}

// Only the test server controls response order. The guest receives no
// inventory, expected count or fixture paths. Keep native events untouched.
function schedule(net, paths, count, reverse) {
  const queued = [];
  function observe(session, counts) {
    const traffic = counts.groupTraffic = { reads: [], replies: [], peak: 0 };
    const active = new Set();
    session.on('Network.requestWillBeSent', event => {
      if (!paths.includes(new URL(event.request.url).pathname)) return;
      active.add(event.requestId);
      traffic.peak = Math.max(traffic.peak, active.size);
    });
    session.on('Network.responseReceived', event => active.delete(event.requestId));
    net.schedule = (path, send) => {
      const index = paths.indexOf(path);
      if (index < 0) return send();
      traffic.reads.push(index);
      const release = () => { traffic.replies.push(index); send(); };
      if (!count) return release();
      queued.push(release);
      if (queued.length === count) {
        if (reverse) queued.reverse();
        for (const reply of queued) reply();
      }
    };
  }
  process.once('trial-assets', observe);
  return () => process.off('trial-assets', observe);
}

async function setup(t, configure) {
  const container = process.env.A11YQUEST_TEST_SECCOMP && boundLauncher(t);
  if (container) {
    const original = chromium.launch.bind(chromium);
    t.mock.method(chromium, 'launch', options => original({ ...options, ...container.launch }));
  }
  const create = await trialGuest(t, insert => {
    configure(insert);
    container?.bind(insert);
  });
  return { app: create(t), launch: container?.launch };
}

async function visit(t, site, count, configure) {
  const { app, launch } = await setup(t, configure);
  const net = Object.assign(transport(t.mock), structuredClone(site));
  const preview = await app('explorepreview', brief);
  assert.deepEqual(net.lookups, []);
  t.after(schedule(net, paths, count, true));
  const result = await app('exploreallow', { token: preview.token });
  await assert.rejects(app('exploreallow', { token: preview.token }));
  return { app, launch, result, net };
}

function report(t, label, r) {
  t.diagnostic(JSON.stringify({ label, status: r.status ?? r.unassisted?.outcome, reason: r.reason,
    boundary: r.boundary, stage: r.moduleStage, mapping: r.mappingStage, rule: r.scriptRule,
    pauses: r.idPauses, received: r.idResponses, children: r.firstVisit?.children, ...r.groupTraffic,
    bound: r.boundBrowser, ms: r.browserMs ?? r.elapsedMs }));
}

function verified(t, label, r, n, reverse) {
  report(t, label, r);
  if (process.env.A11YQUEST_TEST_SECCOMP) assert.equal(r.boundBrowser, true);
  if (r.unassisted) assert.equal(r.unassisted.outcome, 'completed');
  else assert.equal(r.status, 'complete');
  const confirmed = (r.unassisted ?? r).confirmed;
  assert.equal(confirmed.length, 1);
  if (!r.unassisted) {
    assert.equal(confirmed[0].input, 'click');
    assert.equal(confirmed[0].navigation.area, 'header');
    assert.equal(confirmed[0].url, start + 'article');
    assert.equal(confirmed[0].shows.name, 'Field guides');
  }
  assert.equal(r.preloadReceived, true);
  assert.equal(r.firstVisit.children, n);
  assert.equal(r.idPauses, 6 + n);
  assert.equal(r.idResponses, r.idPauses);
  assert.equal(r.blockedRequests, 0);
  const { peak, reads, replies } = r.groupTraffic;
  assert.equal(peak, n);
  assert.deepEqual(reads.toSorted(), Array.from({ length: n }, (_, i) => i));
  assert.deepEqual(replies, reverse ? reads.toReversed() : reads);
  assert.deepEqual(r.handoffs.toSorted(), ['/', ...startup, ...paths.slice(0, n), '/article'].map(key).sort());
}

test('the one-file control keeps a second concurrent request out', async t => {
  const { result } = await visit(t, fixture(2), 2, pairedTrial);
  report(t, 'two under original rule', result);
  assert.equal(result.status, 'interrupted');
  assert.equal(result.additionalScript, 'other');
  assert.ok(result.groupTraffic.reads.length <= 1);
  assert.equal(result.firstVisit.children, 0);
  assert.equal(result.approve, undefined);
});

test('one-file control still rejects six candidates before a child read', async t => {
  const { result } = await visit(t, fixture(6), 6, pairedTrial);
  report(t, 'single-file control', result);
  assert.equal(result.status, 'interrupted');
  assert.equal(result.candidateCount, 6);
  assert.deepEqual(result.groupTraffic.reads, []);
  assert.equal(result.firstVisit.children, 0);
  assert.equal(result.approve, undefined);
});

// Independently extract and install even for negative runs. Only the
// fixture transport and browser launch configuration live outside the ZIP.
async function recorded(t, n) {
  const site = fixture(n);
  const { result, app, launch } = await visit(t, site, n, concurrentTrial);
  verified(t, 'explore ' + n, result, n, true);
  const saved = await app('approve', { token: result.approve });
  let archive;
  return async (label, { width = 1280, count = n, reverse = false, change, refuse = false } = {}) => {
    const preview = await app('export', saved);
    archive ??= preview.sha256;
    assert.equal(preview.sha256, archive);
    const { cwd, contents } = await extract(t, app, preview);
    assert.doesNotMatch(contents.toString(), /part-\d\.js|nested\.json|A11YQUEST_TEST_SECCOMP/);
    const plan = JSON.parse(readFileSync(join(cwd, 'replay.json'))).plan;
    assert.equal(plan.scripts.length, 2);
    assert.equal(Object.keys(plan.scripts[0]).length, 5 + n);
    for (const path of paths.slice(0, n)) assert.match(plan.scripts[0][key(path)], /^inline:[a-f0-9]{64}$/);
    const copy = structuredClone(site);
    change?.(copy.scripts);
    simulateDocuments(cwd, copy.body, copy.article, false, {}, copy.scripts);
    const config = join(cwd, 'playwright.config.mjs');
    appendFileSync(config, '\n(' + schedule.toString() + ')(state,' + JSON.stringify(paths) + ',' + count + ',' + reverse + ');');
    renameSync(config, join(cwd, 'fixture.mjs'));
    const use = { viewport: { width, height: 720 } };
    if (launch) use.launchOptions = { executablePath: launch.executablePath, chromiumSandbox: true };
    writeFileSync(config, "import './fixture.mjs';\nexport default " + JSON.stringify({ use }));
    const run = replayExtraction(cwd);
    if (!refuse) {
      const replay = await run;
      verified(t, label, replay, n, reverse);
      return replay;
    }
    await assert.rejects(run, { code: 1, stdout: /^indeterminate / });
    const replay = replayResult(cwd);
    report(t, label, replay);
    if (launch) assert.equal(replay.boundBrowser, true);
    assert.deepEqual(replay.unassisted.confirmed, []);
    return replay;
  };
}

for (let n = 1; n <= 6; n++) {
  test(n + ' in flight with reverse replies and fresh ZIP', async t => {
    const fresh = await recorded(t, n);
    await fresh('replay ' + n, { width: 900 });
  });
}

test('the same ZIP with one changed file at a time', async t => {
  const fresh = await recorded(t, 6);
  for (const [i, path] of paths.slice(0, 6).entries()) {
    const r = await fresh('changed ' + i, { refuse: true, reverse: i % 2 === 0,
      change: files => { files[path].body += ' '; } });
    assert.equal(r.scriptRule, 'response');
    assert.equal(r.groupTraffic.reads.length, 6);
    assert(!r.handoffs.includes(key(path)));
    assert(!r.handoffs.includes(key('/article')));
  }
  for (const [header, value] of [['content-type', 'Text/JavaScript'], ['content-disposition', 'INLINE']]) {
    const r = await fresh(header, { refuse: true, change: files => {
      const script = files[paths[2]];
      script.headers[header] = value;
      script.fields[header] = [value];
    } });
    assert.equal(r.scriptRule, 'response');
    assert(!r.handoffs.includes(key(paths[2])));
  }
  await fresh('unchanged after substitutions');
});

test('the exact set, calling code, navigation and visible heading remain required', async t => {
  const fresh = await recorded(t, 6);
  const fewer = await fresh('missing', { refuse: true, count: 5, width: 910 });
  assert.equal(fewer.scriptRule, 'missing');
  assert.equal(fewer.firstVisit.children, 5);
  const extra = await fresh('extra', { refuse: true, width: 950 });
  assert.equal(extra.scriptRule, 'address');
  assert(!extra.groupTraffic.reads.includes(6));
  const computed = await fresh('same file by computed call', { refuse: true, width: 920 });
  assert.equal(computed.mappingStage, 'requester');
  assert(!computed.groupTraffic.reads.includes(2));
  const late = await fresh('same code after handoff', { refuse: true, count: 0, width: 960 });
  assert.equal(late.mappingStage, 'afterHandoff');
  assert.deepEqual(late.groupTraffic.reads, [0]);
  const other = await fresh('different destination', { refuse: true, width: 930 });
  assert.equal(other.boundary, 'navigation');
  assert.equal(other.firstVisit.children, 6);
  assert(!other.handoffs.includes(key('/other')));
  const hidden = await fresh('hidden heading', { refuse: true, width: 940 });
  assert.equal(hidden.unassisted.reason, 'outcome');
  assert.equal(hidden.firstVisit.children, 6);
  assert(hidden.handoffs.includes(key('/article')));
  await fresh('immediate after failures', { count: 0 });
});

test('immediate replies use the same caller checks', async t => {
  const { result } = await visit(t, fixture(6), 0, concurrentTrial);
  verified(t, 'immediate', result, 6, false);
});

test('a literal mapping cannot start a second wave after the first handoff', async t => {
  const site = fixture(2);
  site.scripts['/caller.js'] = file(registration('41,t=>{t.A(52).then(()=>t.A(53))}'));
  const { result } = await visit(t, site, 0, concurrentTrial);
  report(t, 'second wave', result);
  assert.equal(result.status, 'interrupted');
  assert.equal(result.boundary, 'unverified');
  assert.deepEqual(result.groupTraffic.reads, [0]);
  assert.equal(result.firstVisit.children, 1);
  assert.equal(result.mappingStage, 'afterHandoff');
  assert.equal(result.approve, undefined);
});

test('unverified siblings cannot borrow another request or registration', async t => {
  for (const [name, change, denied] of [
    ['seventh candidate', () => fixture(7), 'all'],
    ['same path', s => {
      const table = s.scripts['/table.js'];
      table.body = table.body.replace('part-5.js', 'part-2.js');
    }, 'all'],
    ['same registration ID', s => {
      const table = s.scripts['/table.js'];
      table.body = table.body.replace('s(78)', 's(75)');
    }, 'all'],
    ['ambiguous key', s => {
      const caller = s.scripts['/caller.js'];
      caller.body = caller.body.replace('t.A(57)', 't.A(54)');
    }, 'all'],
    ['wrong caller', s => {
      const caller = s.scripts['/caller.js'];
      caller.body = caller.body.replace('innerWidth === 920', 'innerWidth === 1280');
    }, 2],
    ['undeclared address', s => {
      const caller = s.scripts['/caller.js'];
      caller.body = caller.body.replace('innerWidth === 950', 'innerWidth === 1280');
    }, 6],
    ['unexpected original declaration', s => {
      s.body += '<script type="text/plain" src="' + paths[4] + '"></script>';
    }, 4],
    ['substituted module', s => { s.scripts[paths[3]] = s.scripts[paths[4]]; }],
    ['extra module', s => { s.scripts[paths[3]] = file(registration('76,()=>{},80,()=>{}')); }],
  ]) await t.test(name, async t => {
    const site = fixture(6);
    const { result, net } = await visit(t, change(site) ?? site, 6, concurrentTrial);
    report(t, name, result);
    assert.equal(result.status, 'interrupted');
    assert.equal(result.reason, 'boundary');
    assert.equal(result.approve, undefined);
    assert.deepEqual(result.confirmed, []);
    assert(!net.requests.includes('/article'));
    if (denied === 'all') {
      assert.deepEqual(result.groupTraffic.reads, []);
    } else if (denied !== undefined) {
      assert(!net.connections.some(options => options.path === paths[denied]));
    } else {
      assert.equal(result.moduleStage, 'registration');
      assert.equal(result.groupTraffic.reads.length, 6);
      assert(!result.handoffs.includes(key(paths[3])));
    }
  });
});
