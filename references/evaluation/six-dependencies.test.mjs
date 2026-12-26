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
import { budgetTrial, concurrentTrial, inventoryTrial, pairedTrial, positionTrial, selectiveTrial, sharedTrial } from './first-visit.mjs';
import { trialGuest } from './guest-trial.mjs';
import { boundLauncher } from './isolated-launch.mjs';
import { boundedInventory } from './bounded-inventory.mjs';
import { brief, denseRegistration, file, preloadBuild, registration, row, startup, workerSizes } from './module-fixture.mjs';

const key = path => digest(new URL(path, start).href);
const paths = Array.from({ length: 7 }, (_, i) => '/_next/static/release/chunks/part-' + i + '.js');

function fixture(n, shared = 0) {
  const site = preloadBuild();
  const members = paths.slice(0, n);
  const table = members.map((path, i) => (52 + i) + ',' + row(path.slice(7), 73 + i));
  const calls = members.map((_, i) => '()=>t.A(' + (52 + i) + ')');
  // #283. Move only the last rows into the caller's registration.
  // Retain a separate startup file even when all rows move.
  const local = table.splice(n - shared);
  site.scripts['/table.js'] = file(registration(table.join(',') || '42,()=>{}'));
  site.scripts['/caller.js'] = file(registration([`41,t=>{
    const calls = [${calls}];
    if (innerWidth === 900) calls.reverse();
    if (innerWidth === 910) calls.pop();
    if (innerWidth === 960) { calls[0]().then(calls[1]); return; }
    if (innerWidth === 950) calls.push(() => insert("${paths[6]}"));
    if (innerWidth === 920) calls[2] = () => t.A(50 + 4);
    for (const call of calls) call();
  }`, ...local].join(',')));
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
  if (shared) {
    // Keep all startup scripts except the loader readable as module
    // registrations. Start only once the original tags have run.
    site.scripts['/runtime.js'].body += site.scripts['/start.js'].body.replace('tools.r(41);',
      'addEventListener("DOMContentLoaded",()=>tools.r(41));');
    site.scripts['/start.js'] = file(registration('43,()=>{}'));
  }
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
    pauses: r.idPauses, received: r.idResponses, children: r.firstVisit?.children, shared: r.firstVisit?.shared, ...r.groupTraffic,
    candidates: r.candidateCount, resolved: r.firstVisit?.resolved,
    inventory: r.inventory, bound: r.boundBrowser, ms: r.browserMs ?? r.elapsedMs }));
}

function verified(t, label, r, n, reverse, declared = startup) {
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
  assert.equal(r.idPauses, 2 + declared.length + n);
  assert.equal(r.idResponses, r.idPauses);
  assert.equal(r.blockedRequests, 0);
  const { peak, reads, replies } = r.groupTraffic;
  assert.equal(peak, n);
  assert.deepEqual(reads.toSorted(), Array.from({ length: n }, (_, i) => i));
  assert.deepEqual(replies, reverse ? reads.toReversed() : reads);
  assert.deepEqual(r.handoffs.toSorted(), ['/', ...declared, ...paths.slice(0, n), '/article'].map(key).sort());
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
async function recorded(t, n, shared = 0, { site = fixture(n, shared), declared = startup,
  trial = shared ? sharedTrial : concurrentTrial, inspect = () => {} } = {}) {
  const { result, app, launch } = await visit(t, site, n, trial);
  verified(t, 'explore ' + n, result, n, true, declared);
  inspect(result);
  if (shared) assert.equal(result.firstVisit.shared, shared);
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
    assert.equal(Object.keys(plan.scripts[0]).length, 1 + declared.length + n + (result.firstVisit.resolved ?? 0));
    for (const path of [...declared, ...paths.slice(0, n)]) {
      assert.match(plan.scripts[0][key(path)], /^inline:[a-f0-9]{64}$/);
    }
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
      const replay = await run.catch(error => {
        report(t, label, replayResult(cwd));
        throw error;
      });
      verified(t, label, replay, n, reverse, declared);
      inspect(replay);
      if (shared) assert.equal(replay.firstVisit.shared, shared);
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

// #283. A file boundary and a module boundary are different claims.
for (const original of [pairedTrial, concurrentTrial]) {
  test('shared modules stay blocked under ' + original.name, async t => {
    const { result, net } = await visit(t, fixture(1, 1), 0, original);
    report(t, 'unchanged control', result);
    assert.equal(result.status, 'interrupted');
    assert.equal(result.candidateCount, 0);
    assert.equal(result.approve, undefined);
    assert.deepEqual(result.groupTraffic.reads, []);
    assert.deepEqual(net.requests.toSorted(), ['/', ...startup].sort());
  });
}

test('shared modules with a separate loader and one child in a fresh ZIP', async t => {
  const fresh = await recorded(t, 1, 1);
  await fresh('one shared row');
});

test('shared modules with one separate row and five local rows in reversed order', async t => {
  const fresh = await recorded(t, 6, 5);
  await fresh('five shared rows', { width: 900 });
  for (const path of ['/runtime.js', '/caller.js', paths[2]]) {
    const changed = await fresh('one changed byte ' + (path === paths[2] ? 'child' : path), {
      refuse: true, change: files => { files[path].body += ' '; },
    });
    assert.equal(changed.scriptRule, 'response');
    assert(!changed.handoffs.includes(key(path)));
    assert(!changed.handoffs.includes(key('/article')));
  }
  const computed = await fresh('same address through a computed call', { refuse: true, width: 920 });
  assert.equal(computed.mappingStage, 'requester');
  assert(!computed.groupTraffic.reads.includes(2));
  const other = await fresh('redirected click', { refuse: true, width: 930 });
  assert.equal(other.boundary, 'navigation');
  assert(!other.handoffs.includes(key('/other')));
  const hidden = await fresh('hidden arrival', { refuse: true, width: 940 });
  assert.equal(hidden.unassisted.reason, 'outcome');
  assert(hidden.handoffs.includes(key('/article')));
  await fresh('after refusals', { count: 0 });
});

test('shared modules cannot borrow another binding, loader or child', async t => {
  const edit = (before, after) => files => {
    const caller = files['/caller.js'];
    assert.equal(caller.body.split(before).length, 2);
    caller.body = caller.body.replace(before, after);
  };
  for (const [name, change, stop] of [
    ['two keys for caller', edit('41,t=>', '40,41,t=>'), 'prediction'],
    ['two keys for table', edit('52,t=>', '51,52,t=>'), 'prediction'],
    ['duplicate key', edit('52,t=>', '52,()=>{},52,t=>'), 'prediction'],
    ['duplicate owner across scripts', files => {
      files['/table.js'] = file(registration('41,()=>{}'));
    }, 'prediction'],
    ['unreadable competing registration', files => {
      files['/table.js'] = file(registration('41,()=>{},41,()=>{}'));
    }, 'ownership'],
    ['competing registration in preload', files => {
      // Duplicate the child key without replacing the running table.
      files['/start.js'] = file(registration('73,()=>{},73,()=>{}'));
    }, 'ownership'],
    ['already registered child', files => {
      files['/table.js'] = file(registration('73,()=>{}'));
    }, 'prediction'],
    ['duplicate invocation', edit('()=>t.A(52)', '()=>t.A(52),()=>t.A(52)'), 'prediction'],
    ['shadowed receiver', edit('()=>t.A(52)', '()=>innerWidth<100?t.A(52):((t)=>t.A(52))(t)'), 'requester'],
    ['caller inside loader', files => {
      files['/runtime.js'].body += '\nfunction fromLoader(t){return t.A(52)}';
      edit('()=>t.A(52)', '()=>innerWidth<100?t.A(52):fromLoader(t)')(files);
    }, 'stack'],
    ['another row for the same path', files => {
      edit('52,t=>', '55,' + row(paths[0].slice(7), 85) + ',52,t=>')(files);
      const loader = files['/runtime.js'];
      loader.body = loader.body.replace('factories.get(key)', 'factories.get(key === 52 ? 55 : key)');
    }, 'requester'],
    ['different module returned', files => {
      files[paths[0]] = file(registration('85,()=>reveal(73)'));
    }, 'registration'],
    ['extra registration', files => {
      files[paths[0]] = file(registration('73,()=>reveal(73),85,()=>{}'));
    }, 'registration'],
  ]) await t.test(name, async t => {
    const site = fixture(1, 1);
    change(site.scripts);
    const { net, result } = await visit(t, site, 0, sharedTrial);
    report(t, name, result);
    assert.equal(result.status, 'interrupted');
    assert.equal(result.boundary, 'unverified');
    assert.equal(result.approve, undefined);
    assert.deepEqual(result.confirmed, []);
    assert.equal(result.firstVisit.children, 0);
    assert(!net.requests.includes('/article'));
    if (stop === 'registration') {
      assert.equal(result.moduleStage, stop);
      assert.deepEqual(result.groupTraffic.reads, [0]);
      assert(!result.handoffs.includes(key(paths[0])));
    } else {
      assert.equal(result.mappingStage, stop);
      assert.deepEqual(result.groupTraffic.reads, []);
      assert(!net.connections.some(options => options.path === paths[0]));
    }
  });
});

// #287. Full registrations, with the final key after the old byte limit.
// The application still needs the original small loader and caller.
function inventoryFixture(sizes, site = fixture(1, 1)) {
  const declared = [...startup];
  for (const [index, size] of sizes.entries()) {
    const url = '/inventory-' + index + '.js';
    const tail = ',' + (200 + index) + ',()=>{}';
    const template = registration((100 + index) + ',()=>""' + tail);
    site.scripts[url] = file(template.replace('""', '"' + 'a'.repeat(size - template.length) + '"'));
    assert.equal(Buffer.byteLength(site.scripts[url].body), size);
    site.body += '<script src="' + url + '"></script>';
    declared.push(url);
  }
  return { site, declared, trial: inventoryTrial };
}

test('bounded inventory keeps the original ceiling in the earlier trial', async t => {
  const { site } = inventoryFixture([65537]);
  const { result } = await visit(t, site, 0, sharedTrial);
  report(t, 'original inventory', result);
  assert.equal(result.mappingStage, 'ownership');
  assert.equal(result.status, 'interrupted');
  assert.deepEqual(result.groupTraffic.reads, []);
});

test('bounded inventory of seven large scripts requires exact fresh ZIP replay', async t => {
  const options = inventoryFixture([65537, 81920, 98304, 114688, 131072, 163840, 262144]);
  const fresh = await recorded(t, 1, 1, { ...options, inspect: r => assert.equal(r.inventory.parsed, 7) });
  await fresh('seven large registrations');
  const url = options.declared.at(-1);
  const changed = await fresh('changed last startup file', { refuse: true, change: files => {
    files[url].body = files[url].body.replace('aaa', 'aba');
  } });
  assert.equal(changed.scriptRule, 'response');
  assert(!changed.handoffs.includes(key(url)));
  assert.deepEqual(changed.groupTraffic.reads, []);
  await fresh('unchanged after refusal');
});

test('bounded inventory stops on limits and conflicts before a child read', async t => {
  for (const [label, sizes, stop, alter] of [
    ['file plus one', [262145], 'file'],
    ['total plus one', [262144, 262144, 262144, 196608, 65537], 'total'],
    ['ninth file', Array(9).fill(65537), 'total'],
    ['unsupported tail', [81920], 'registration', s => { s.body += '\nvoid 0;'; }],
    ['invalid syntax', [81920], 'worker', s => { s.body += '('; }],
    ['excess registrations', [81920], 'registration', s => {
      s.body = registration(Array.from({ length: 4097 }, (_, i) => i + 1000).join(',') + ',()=>{}') + ' '.repeat(65536);
    }],
    ['owner after 64 KiB', [131072], 'prediction', s => { s.body = s.body.replace('200,', '43,'); }],
  ]) await t.test(label, async t => {
    const { site } = inventoryFixture(sizes);
    alter?.(site.scripts['/inventory-0.js']);
    const { result, net } = await visit(t, site, 0, inventoryTrial);
    report(t, label, result);
    assert.equal(result.status, 'interrupted');
    assert.equal(result.inventory.stop ?? result.mappingStage, stop);
    assert.equal(result.approve, undefined);
    assert.deepEqual(result.confirmed, []);
    assert.deepEqual(result.groupTraffic.reads, []);
    assert(!net.requests.includes('/article'));
    if (sizes.length === 1 && stop !== 'prediction') assert(!result.handoffs.includes(key('/inventory-0.js')));
  });
});

test('bounded inventory never enlarges the caller or returned child allowance', async t => {
  for (const path of ['/caller.js', paths[0]]) await t.test(path, async t => {
    const site = fixture(1, 1);
    site.scripts[path].body += ' '.repeat(65536);
    const { result } = await visit(t, site, 0, inventoryTrial);
    report(t, 'oversized role', result);
    assert.equal(result.status, 'interrupted');
    assert.equal(result.approve, undefined);
    assert.equal(result.firstVisit.children, 0);
    assert(!result.handoffs.includes(key(paths[0])));
    if (path === paths[0]) assert.equal(result.moduleStage, 'registration');
    else {
      assert.equal(result.mappingStage, 'stack');
      assert.deepEqual(result.groupTraffic.reads, []);
    }
  });
});

test('bounded inventory terminates a stalled worker without publishing a prefix', async () => {
  const counts = {};
  const input = Buffer.alloc(65537);
  const inventory = boundedInventory('data:text/javascript,setInterval(()=>{},1000)', import.meta.url, counts);
  await assert.rejects(inventory.prepare(input, new AbortController().signal), /inventory unavailable/);
  assert.equal(counts.inventory.stop, 'time');
  assert.equal(counts.inventory.detail, 'file');
  assert.equal(counts.inventory.parsed, 0);
  assert(!inventory.entries.has(input));
});

test('bounded inventory at eight files and one MiB includes a dense registration', async t => {
  const options = inventoryFixture(Array(8).fill(131072));
  const factories = Array.from({ length: 1600 }, (_, i) =>
    (1000 + i) + ',t=>{const item=' + i + ';return [item,item+1]}');
  const source = registration(factories.join(','));
  assert(source.length > 65536 && source.length <= 131072);
  options.site.scripts['/inventory-0.js'] = file(source.padEnd(131072));
  const fresh = await recorded(t, 1, 1, { ...options, inspect: r => {
    assert.equal(r.inventory.parsed, 8);
    assert.equal(r.inventory.bytes, 1048576);
  } });
  await fresh('dense registration at both ceilings');
});

// #289. Twelve predictions, seven possible addresses, six browser requests.
// Pairs share a line and alternate between first and last call positions.
function alternatives(sizes = []) {
  const site = fixture(6, 5);
  const rows = paths.slice(1, 6).map((path, i) => (53 + i) + ',' + row(path.slice(7), 74 + i));
  const calls = rows.map((_, i) => {
    const invoke = 't.A(' + (53 + i) + ')';
    return '()=>innerWidth' + (i % 2 ? '!==' : '===') + '910?' + invoke + ':' + invoke;
  });
  const files = site.scripts;
  files['/table.js'] = file(registration('52,' + row(paths[0].slice(7), 73) + ',58,' + row(paths[6].slice(7), 79)));
  files['/caller.js'] = file(registration([`41,t=>{
    const calls = [()=>t.A(52),${calls}];
    if (innerWidth < 100) calls.push(()=>t.A(58));
    if (innerWidth === 900) calls.reverse();
    if (innerWidth === 920) calls[2] = () => t.A(50 + 4);
    if (innerWidth === 950) calls.push(() => insert("${paths[6]}"));
    if (innerWidth === 960) { calls[0]().then(calls[1]); return; }
    if (innerWidth < 100) { t.A(50+2); t.A(50+3); t.A(50+4); }
    for (const call of calls) call();
  }`, ...rows].join(',')));
  return { ...inventoryFixture(sizes, site), trial: positionTrial };
}

test('duplicate positions retain the earlier refusal for twelve predictions', async t => {
  const { result } = await visit(t, alternatives().site, 6, inventoryTrial);
  report(t, 'old group limit', result);
  assert.equal(result.candidateCount, 12);
  assert.equal(result.status, 'interrupted');
  assert.equal(result.approve, undefined);
  assert.deepEqual(result.groupTraffic.reads, []);
});

test('duplicate positions select five exact calls and pin them across fresh ZIPs', async t => {
  const options = alternatives([65537, 81920, 98304, 114688, 131072, 163840, 262144]);
  const fresh = await recorded(t, 6, 5, { ...options, inspect: r => {
    assert.equal(r.candidateCount, 12);
    assert.equal(r.unresolvedCalls, 4);
    assert.equal(r.firstVisit.resolved, 5);
    assert.equal(r.inventory.parsed, 7);
  } });
  await fresh('reversed calls', { width: 900 });
  const switched = await fresh('changed position only', { width: 910, count: 0, refuse: true });
  assert.equal(switched.scriptRule, 'position');
  assert(switched.groupTraffic.reads.every(i => i === 0));
  const computed = await fresh('computed branch', { width: 920, refuse: true });
  assert.equal(computed.mappingStage, 'position');
  assert(!computed.groupTraffic.reads.includes(2));
  const late = await fresh('later wave', { width: 960, count: 0, refuse: true });
  assert.equal(late.mappingStage, 'afterHandoff');
  assert.deepEqual(late.groupTraffic.reads, [0]);
  const replaced = await fresh('changed child', { refuse: true, change: files => { files[paths[3]].body += ' '; } });
  assert.equal(replaced.scriptRule, 'response');
  assert(!replaced.handoffs.includes(key(paths[3])));
  const other = await fresh('other destination', { width: 930, refuse: true });
  assert.equal(other.boundary, 'navigation');
  assert(!other.handoffs.includes(key('/other')));
  const hidden = await fresh('hidden heading', { width: 940, refuse: true });
  assert.equal(hidden.unassisted.reason, 'outcome');
  assert(hidden.handoffs.includes(key('/article')));
  await fresh('original positions again', { count: 0 });
});

// Both rows name the same file and continuation. The observed function
// positions must identify one coherent pair, even when names are equal.
function pairedRows(calls = 'if(innerWidth===910)t.A(52);else t.A(56)', id = 73) {
  const site = fixture(1, 1);
  const target = paths[0].slice(7);
  site.scripts['/caller.js'] = file(registration('41,t=>{' + calls + '},52,' + row(target, 73) +
    ',56,' + row(target, id)));
  return site;
}

test('duplicate positions require the same call and table row as the approved visit', async t => {
  const site = pairedRows();
  const runtime = site.scripts['/runtime.js'];
  runtime.body = runtime.body.replace('factories.get(key)', 'factories.get(innerWidth===970 && key===56 ? 52 : key)');
  const fresh = await recorded(t, 1, 1, { site, trial: positionTrial, inspect: r => {
    assert.equal(r.candidateCount, 2);
    assert.equal(r.firstVisit.resolved, 1);
  } });
  await fresh('selected later row');
  const switched = await fresh('other valid pair', { width: 910, refuse: true });
  assert.equal(switched.scriptRule, 'position');
  assert.deepEqual(switched.groupTraffic.reads, []);
  const mixed = await fresh('wrong table for call', { width: 970, refuse: true });
  assert.equal(mixed.mappingStage, 'position');
  assert.deepEqual(mixed.groupTraffic.reads, []);
  await fresh('matching row after refusals');
});

test('duplicate positions cannot cover an ambiguous inventory or a seventh request', async t => {
  for (const [name, make] of [
    ['three calls', () => pairedRows('if(innerWidth<100)t.A(52);else if(innerWidth<200)t.A(56);else t.A(52)')],
    ['different child IDs', () => pairedRows(undefined, 74)],
    ['cross-file alternatives', () => {
      const site = fixture(1, 0);
      site.scripts['/caller.js'] = file(registration('41,t=>{if(innerWidth<100)t.A(52);else t.A(52)}'));
      site.scripts['/runtime.js'].body += '\naddEventListener("DOMContentLoaded",()=>tools.r(41))';
      site.scripts['/start.js'] = file(registration('43,()=>{}'));
      return site;
    }],
    ['same child ID at different addresses', () => {
      const { site } = alternatives();
      const table = site.scripts['/table.js'];
      table.body = table.body.replace('s(79)', 's(74)');
      return site;
    }],
    ['eight addresses', () => {
      const site = fixture(6, 5);
      const table = site.scripts['/table.js'];
      table.body = registration('52,' + row(paths[0].slice(7), 73) + ',58,' +
        row(paths[6].slice(7), 79) + ',59,' + row('static/release/chunks/unused.js', 80));
      const caller = site.scripts['/caller.js'];
      caller.body = caller.body.replace('const calls', 'if(innerWidth<100){t.A(58);t.A(59)}const calls');
      return site;
    }],
    ['thirteen entries', () => {
      const { site } = alternatives();
      const caller = site.scripts['/caller.js'];
      caller.body = caller.body.replace('t.A(50+2)', 't.A(52)');
      return site;
    }],
    ['seventh request', () => {
      const { site } = alternatives();
      const caller = site.scripts['/caller.js'];
      caller.body = caller.body.replace('innerWidth < 100', 'innerWidth > 100');
      return site;
    }],
  ]) await t.test(name, async t => {
    const { result, net } = await visit(t, make(), 7, positionTrial);
    report(t, name, result);
    assert.equal(result.status, 'interrupted');
    assert.equal(result.boundary, 'unverified');
    assert.equal(result.approve, undefined);
    assert.equal(result.firstVisit.children, 0);
    assert.deepEqual(result.confirmed, []);
    assert(!net.requests.includes('/article'));
    if (name === 'seventh request') {
      assert.equal(result.groupTraffic.peak, 7);
      assert(!result.groupTraffic.reads.includes(6));
      assert(result.groupTraffic.reads.length <= 6);
    } else {
      if (name === 'eight addresses') assert.equal(result.candidateCount, 8);
      if (name === 'thirteen entries') assert.equal(result.candidateCount, 13);
      assert.deepEqual(result.groupTraffic.reads, []);
    }
  });
});

// #293. Synthetic assignments reproduce the earlier combined byte count,
// not a public page's script sizes, order, source or worker failure.
test('isolated budget compares the same seven inputs across two ceilings and fresh ZIPs', async t => {
  const options = alternatives(workerSizes);
  const name = '/inventory-5.js';
  options.site.scripts[name] = file(denseRegistration(1600).padEnd(workerSizes[5]));
  await t.test('one MiB control', async t => {
    const { result } = await visit(t, options.site, 0, positionTrial);
    report(t, 'one MiB comparison', result);
    assert.equal(result.status, 'interrupted');
    assert.equal(result.inventory.stop, 'total');
    assert.equal(result.inventory.detail, 'bytes');
    assert.equal(result.inventory.at, 7);
    assert.equal(result.approve, undefined);
    assert.deepEqual(result.groupTraffic.reads, []);
  });

  const fresh = await recorded(t, 6, 5, { ...options, trial: budgetTrial, inspect: r => {
    assert.equal(r.firstVisit.resolved, 5);
    assert.equal(r.inventory.bytes, 1124818);
    assert.equal(r.inventory.parsed, 7);
  } });
  await fresh('expanded budget with reversed requests', { width: 900 });
  const changed = await fresh('changed dense startup', { refuse: true, change: scripts => {
    scripts[name].body = scripts[name].body.replace('value=0;', 'value=1;');
  } });
  assert.equal(changed.scriptRule, 'response');
  assert(!changed.handoffs.includes(key(name)));
  assert.deepEqual(changed.groupTraffic.reads, []);
  const switched = await fresh('changed call under expanded budget', { width: 910, count: 0, refuse: true });
  assert.equal(switched.scriptRule, 'position');
  assert(switched.groupTraffic.reads.every(i => i === 0));
  await fresh('original budget trial after refusals');
});

test('isolated budget allows exactly 1.25 MiB on exploration and fresh replay', async t => {
  const options = inventoryFixture(Array(8).fill(163840));
  const fresh = await recorded(t, 1, 1, { ...options, trial: budgetTrial, inspect: r => {
    assert.equal(r.inventory.bytes, 1310720);
    assert.equal(r.inventory.parsed, 8);
  } });
  await fresh('exact expanded budget');
});

test('isolated budget refuses excess inputs and conflicting keys before any child read', async t => {
  for (const [label, sizes, detail] of [
    ['aggregate plus one', [...Array(7).fill(163840), 163841], 'bytes'],
    ['file plus one', [262145], 'size'],
    ['ninth input', Array(9).fill(65537), 'count'],
    ['late owner conflict', Array(8).fill(163840), 'ownership'],
  ]) await t.test(label, async t => {
    const { site } = inventoryFixture(sizes);
    if (detail === 'ownership') {
      const last = site.scripts['/inventory-7.js'];
      last.body = last.body.replace('207,', '200,');
    }
    const { result } = await visit(t, site, 0, budgetTrial);
    report(t, label, result);
    assert.equal(result.status, 'interrupted');
    if (detail === 'ownership') {
      assert.equal(result.inventory.parsed, 8);
      assert.equal(result.mappingStage, 'prediction');
    } else assert.equal(result.inventory.detail, detail);
    assert.equal(result.approve, undefined);
    assert.deepEqual(result.confirmed, []);
    assert.deepEqual(result.groupTraffic.reads, []);
  });
});

// #297. No large file may serve as a browser frame. Its complete key
// inventory and unresolved calls still participate in every prediction.
const densePath = '/inventory-5.js';
function selectiveFixture() {
  const options = alternatives(workerSizes);
  const tail = ',6000,t=>t.A(10+42),6001,' + row('static/release/chunks/unused.js', 6002);
  const source = denseRegistration(4000).replace(']);', tail + ']);');
  assert(source.indexOf('t.A(') > 65536 && source.length <= workerSizes[5]);
  options.site.scripts[densePath] = file(source.padEnd(workerSizes[5]));
  return { ...options, trial: selectiveTrial };
}

test('selective scopes retain independent position, response and arrival checks on fresh ZIPs', async t => {
  const fresh = await recorded(t, 6, 5, { ...selectiveFixture(), inspect: r => {
    assert.equal(r.inventory.parsed, 7);
    assert.equal(r.inventory.bytes, 1124818);
    assert.equal(r.unresolvedCalls, 5);
    assert.equal(r.candidateCount, 12);
    assert.equal(r.firstVisit.resolved, 5);
  } });
  await fresh('selective reversed order', { width: 900 });
  const changed = await fresh('changed unrelated factory', { refuse: true, change: scripts => {
    scripts[densePath].body = scripts[densePath].body.replace('value=3999;', 'value=3998;');
  } });
  assert.equal(changed.scriptRule, 'response');
  assert(!changed.handoffs.includes(key(densePath)));
  assert.deepEqual(changed.groupTraffic.reads, []);
  const switched = await fresh('selective changed position', { width: 910, count: 0, refuse: true });
  assert.equal(switched.scriptRule, 'position');
  assert(switched.groupTraffic.reads.every(i => i === 0));
  const other = await fresh('selective wrong destination', { width: 930, refuse: true });
  assert.equal(other.boundary, 'navigation');
  assert(!other.handoffs.includes(key('/other')));
  const hidden = await fresh('selective hidden heading', { width: 940, refuse: true });
  assert.equal(hidden.unassisted.reason, 'outcome');
  assert(hidden.handoffs.includes(key('/article')));
  await fresh('unchanged selective ZIP');
});

test('selective scopes cannot suppress late ownership or extra candidates', async t => {
  for (const [label, from, to] of [
    ['late duplicate owner', '4999,t=>', '100,t=>'],
    ['late extra candidate', 't.A(10+42)', 't.A(52)'],
  ]) await t.test(label, async t => {
    const { site } = selectiveFixture();
    const script = site.scripts[densePath];
    assert(script.body.indexOf(from) > 65536);
    script.body = script.body.replace(from, to);
    const { result } = await visit(t, site, 0, selectiveTrial);
    report(t, label, result);
    assert.equal(result.inventory.parsed, 7);
    assert.equal(result.status, 'interrupted');
    assert.equal(result.mappingStage, 'prediction');
    assert.equal(result.candidateCount, label === 'late extra candidate' ? 13 : 12);
    assert.equal(result.approve, undefined);
    assert.deepEqual(result.confirmed, []);
    assert.deepEqual(result.groupTraffic.reads, []);
  });
});
