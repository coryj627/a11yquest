import assert from 'node:assert/strict';
import test from 'node:test';
import { chromium } from '../ilts-04/node_modules/@playwright/test/index.mjs';
import { start, transport } from '../playwright/document-transport.mjs';
import { pairedTrial } from './first-visit.mjs';
import { trialGuest } from './guest-trial.mjs';
import { brief, child, denseRegistration, file, path, preloadBuild, registration, row, second, startup } from './module-fixture.mjs';
import { describeRequest, requestMapping } from './module-mappings.mjs';
import { stopBeforeDynamic, watchPositions, watchSix } from './pending-pair.mjs';

function mixed() {
  const site = preloadBuild();
  const files = site.scripts;
  const list = row('static/release/chunks/third.js', 75)
    .replace('third.js"]', 'third.js","static/release/chunks/fourth.js"]');
  files['/table.js'] = file(registration('52,' + row(path, 73) +
    ',53,' + row(second.slice(7), 74) + ',54,' + list));
  files['/caller.js'] = file(registration(`41,t=>{
    t.A(52);
    if(innerWidth<100)t.A(53);else t.A(50+3);
    t.A(54);
    insert("/fifth.js");
  }`));
  files['/start.js'] = file(`addEventListener("load",()=>{
    tools.r(41);
    const tag=document.createElement("script");
    tag.src="/sixth.js";
    document.head.appendChild(tag);
  })`);
  return site;
}

async function observe(t, site, analysis, declared = startup) {
  let browser;
  if (analysis) {
    const launch = chromium.launch.bind(chromium);
    t.mock.method(chromium, 'launch', async options => {
      assert.equal(browser, undefined);
      browser = await launch(options);
      return browser;
    });
  }
  const create = await trialGuest(t, insert => {
    pairedTrial(insert);
    stopBeforeDynamic(insert);
    // Omit five native markers in the fixture. No production event or
    // timing changes. Only the first hold can establish route identity.
    insert('interactive', '    const fields = event.responseHeaders?.filter(h => h.name.toLowerCase() === marker);',
      '    if (event.resourceType === "Script" && !' + JSON.stringify([...declared, child]) +
      '.includes(new URL(event.request.url).pathname)) return;');
  });
  const net = Object.assign(transport(t.mock), site);
  const app = create(t);
  const { token } = await app('explorepreview', brief);
  assert.deepEqual(net.lookups, []);
  const finish = analysis ? watchPositions(t) : watchSix(t);
  const visit = await app('exploreallow', { token });
  assert.equal(visit.inventory, undefined);
  if (analysis) await assert.rejects(finish({ isConnected: () => true }, analysis), /shutdown/);
  const report = await finish(browser, analysis);
  assert.equal(await finish(browser, analysis), undefined);
  t.diagnostic(JSON.stringify(report));
  assert.equal(visit.status, 'interrupted');
  assert.equal(visit.approve, undefined);
  assert.deepEqual(visit.confirmed, []);
  assert.deepEqual(net.requests.sort(), ['/', ...declared].sort());
  assert.equal(net.lookups.length, 1 + net.requests.length);
  assert.equal(net.connections.length, net.requests.length);
  assert.equal(visit.firstVisit.children, 0);
  assert.doesNotMatch(JSON.stringify(report), /https:|\.js|requestId|scriptId|sha256|[a-f\d]{32}/);
  return report;
}

test('report six distinct script requests even when five holds are missing', async t => {
  const result = await observe(t, mixed());
  assert.equal(result.routes, 6);
  assert.equal(result.native, 6);
  assert.equal(result.distinct, 6);
  assert.equal(result.held, 1);
  assert.equal(result.commonSnapshot, true);
  const [first, computed, third, fourth, fifth, sixth] = result.checks;
  assert.deepEqual(result.checks.map(c => c.held), [true, false, false, false, false, false]);
  assert(result.checks.every(c => c.addresses === 1 && c.declaration === 'missing'));
  assert.equal(first.prediction, 'exact');
  assert.equal(first.stage, 'mapped');
  assert.equal(first.insertionRule, 'parameter');
  assert.equal(computed.prediction, 'exact');
  assert.equal(computed.stage, 'requester');
  assert.deepEqual([third, fourth].map(c => [c.prediction, c.stage, c.listSize, c.listMatches, c.listPosition]),
    [['absent', 'mapping', 2, 1, 1], ['absent', 'mapping', 2, 1, 2]]);
  assert.equal(third.list, 1);
  assert.equal(fourth.list, third.list);
  assert.equal(fourth.samePositionsAs, 3);
  assert.equal(computed.samePositionsAs, undefined);
  assert.equal(fifth.rule, 'bounds');
  assert.equal(fifth.prediction, 'absent');
  assert.equal(fifth.operation, 'appendChild');
  assert.equal(sixth.operation, undefined);
});

test('the same address can match predicted code even without a route hold', async t => {
  const site = mixed();
  const caller = site.scripts['/caller.js'];
  caller.body = caller.body.replace('if(innerWidth<100)t.A(53);else t.A(50+3);', 't.A(53);');
  site.body += '<script type="text/plain" src="/fifth.js"></script>';
  const { checks } = await observe(t, site);
  assert.equal(checks[1].stage, 'mapped');
  assert.equal(checks[1].held, false);
  assert.equal(checks[4].declaration, 'ineligible');
  assert.equal(checks[4].operation, undefined);
});

test('matching strings outside the file argument cannot supply list evidence', async t => {
  const site = mixed();
  const table = site.scripts['/table.js'];
  table.body = table.body.replace('fourth.js"].map(x=>t.l(x))',
    'fourth.js"].map((x,i)=>t.l("static/release/chunks/"+(i?"fourth":"third")+".js"))');
  const { checks } = await observe(t, site);
  assert.equal(checks.length, 6);
  for (const check of checks.slice(2, 4)) {
    assert.equal(check.stage, 'mapping');
    assert.equal(check.listSize, undefined);
  }
});

test('cutoff preserves missing evidence, mixed snapshots and ambiguous predictions', t => {
  const targets = [child, second, '/missing.js', '/secret.js', '/late.js'].map(s => new URL(s, start).href);
  const [a, b] = targets;
  const one = { target: a, key: 10, id: 12 };
  const before = { calls: 2, choices: [one, { ...one, target: b }] };
  const stack = { frames: [{}], count: 1, seen: [] };
  const requests = new Map([[start, { received: true }]]);
  for (const target of targets) requests.set(target, { type: 'Script', stack, before });
  delete requests.get(targets[2]).stack;
  requests.get(targets[4]).before = { calls: 1, choices: [one] };
  const finish = watchSix(t);
  process.emit('pending-pair', start, [a, a, ...targets.slice(2)], { url: start, requests, deliveries: new Map() });
  requests.get(a).held = true;
  requests.get(a).before = { calls: 1, choices: [one] };
  requests.clear();
  const result = finish();
  assert.equal(result.commonSnapshot, false);
  assert.equal(result.held, 0);
  assert.deepEqual(result.checks.map(r => r.addresses), [2, 0, 1, 1, 1]);
  assert.deepEqual(result.checks.map(r => r.prediction), ['ambiguous', 'ambiguous', undefined, undefined, 'absent']);
  assert.deepEqual(result.checks.map(r => r.stage), ['stack', 'stack', 'noStack', 'address', 'stack']);
  assert.equal(finish(), undefined);
});

test('no document or an oversized group cannot produce a selected subset', t => {
  for (const size of [0, 7]) {
    const targets = Array.from({ length: size }, (_, i) => start + i + '.js');
    const requests = new Map([[start, { received: true }]]);
    for (const target of targets) requests.set(target, { type: 'Script' });
    const finish = watchSix(t);
    process.emit('pending-pair', start, targets, size && { url: start, requests, deliveries: new Map() });
    assert.deepEqual(finish(), size ? { routes: 7, distinct: 7, native: 7, held: 0 } : { routes: 0, distinct: 0 });
  }
});

test('27 frames can fail at different requirements without granting a mapping', () => {
  const source = id => ({ id, url: start + id + '.js', reason: 'parser',
    startLine: 0, startColumn: 0, bytes: Buffer.alloc(1), hash: 'different' });
  const seen = ['loader', 'table', 'caller'].map(source);
  const frames = Array.from({ length: 27 }, (_, i) => {
    const script = seen[i === 2 || i === 3 ? 1 : i > 4 ? 2 : 0];
    return { scriptId: script.id, url: script.url, lineNumber: 1, columnNumber: i };
  });
  for (const [rule, vary] of [
    ['loaderFrames', s => { s.frames[1] = s.frames[2]; }],
    ['tableFrames', s => { s.frames[3] = s.frames[5]; }],
    ['loaderReturn', s => { s.frames[4] = s.frames[5]; }],
    ['missingSource', s => s.seen.pop()],
    ['ambiguousSource', s => s.seen.push(s.seen[0])],
    ['sourceSize', s => { s.seen[2].bytes = Buffer.alloc(65537); }],
    ['position', s => { s.frames[5].columnNumber = -1; }],
    ['sourceCount', s => { s.frames[5] = s.frames[2]; }],
    ['sourceBytes', () => {}],
  ]) {
    const sample = structuredClone({ url: start, target: start + 'child.js', seen, frames, count: frames.length });
    vary(sample);
    assert.deepEqual(requestMapping(sample), { stage: 'stack', mapped: false });
    const result = describeRequest(sample, { choices: [], calls: 0 }, new Map());
    assert.equal(result.depth, 27);
    assert.equal(result.rule, rule);
  }
});

for (const location of ['table', 'loader']) {
  test('five calls sharing the ' + location + ' file fail the same source count check', async t => {
    const site = preloadBuild();
    const files = site.scripts;
    const keys = [53, 54, 55, 56, 57];
    const rows = keys.map(key => key + ',' + row('static/release/chunks/group-' + key + '.js', key + 21));
    const calls = keys.map(key => 't.A(' + key + ')').join(';');
    if (location === 'table') rows.push('42,t=>{' + calls + '}');
    else files['/runtime.js'].body += '\nfunction callNext(t){' + calls + '}';
    files['/table.js'] = file(registration(['52,' + row(path, 73), ...rows].join(',')));
    const next = location === 'table' ? 't.r(42)' : 'callNext(t)';
    files['/caller.js'] = file(registration('41,t=>{t.A(52);' + next + '}'));
    files['/start.js'] = file('addEventListener("load",()=>tools.r(41))');
    const { checks, inventory } = await observe(t, site);
    assert.deepEqual(inventory, { tags: 4, handed: 4, confirmed: 4, current: true, accepted: 2,
      skipped: 2, oversized: 0, skippedPreloads: 1, commonLoader: true, skippedLoader: true,
      calls: location === 'table' ? 6 : 1, candidates: location === 'table' ? 6 : 1,
      ambiguous: false, complete: false });
    assert.equal(checks.length, 6);
    assert.equal(checks[0].stage, 'mapped');
    for (const check of checks.slice(1)) {
      assert.equal(check.prediction, 'absent');
      assert.equal(check.stage, 'stack');
      assert.equal(check.rule, 'sourceCount');
      assert.equal(check.callerShares, location);
      assert.equal(check.localMatches, location === 'table' ? 1 : 0);
      assert.equal(check.localStage, location === 'table' ? 'mapped' : undefined);
    }
  });
}

test('only the verified loader can remain outside a complete startup inventory', async t => {
  const site = preloadBuild();
  const files = site.scripts;
  files['/runtime.js'].body += '\naddEventListener("load",()=>tools.r(41))';
  files['/start.js'] = file(registration('42,()=>{}'));
  files['/caller.js'] = file(registration('41,t=>{t.A(52);t.A(53)},53,' + row(second.slice(7), 74)));
  files['/table.js'] = file(registration('52,' + row(path, 73)));
  const { checks, inventory } = await observe(t, site);
  assert.equal(inventory.complete, true);
  assert.equal(inventory.accepted, 3);
  assert.equal(inventory.skipped, 1);
  assert.equal(checks[1].held, false);
  assert.equal(checks[1].prediction, 'absent');
  assert.equal(checks[1].callerShares, 'table');
  assert.equal(checks[1].localStage, 'mapped');
});

test('a large preloaded script stays outside the supported inventory', async t => {
  const site = preloadBuild();
  site.scripts['/start.js'] = file('addEventListener("load",()=>tools.r(41))' + ' '.repeat(65537));
  const { inventory } = await observe(t, site);
  assert.equal(inventory.complete, false);
  assert.equal(inventory.oversized, 1);
  assert.equal(inventory.skippedPreloads, 1);
});

test('later startup inputs and late receipts cannot upgrade a pending request', t => {
  for (const same of [true, false]) {
    const target = start + 'child.js';
    const parent = start + 'parent.js';
    const before = { choices: [], calls: 0, accepted: 0, skipped: 1 };
    const requests = new Map([[start, { received: true }], [parent, { type: 'Script', reason: 'parser' }],
      [target, { type: 'Script', before }]]);
    const body = Buffer.from('page');
    const doc = { url: start, requests, startupSnapshot: same ? before : { ...before },
      deliveries: new Map([[start, body], [parent, Buffer.from('unknown')]]) };
    const finish = watchSix(t);
    process.emit('pending-pair', start, [target], doc, { url: start, body, scriptHints: { scripts: [parent] } });
    requests.get(parent).received = true;
    doc.startupSnapshot = before;
    assert.deepEqual(finish().inventory, { tags: 1, handed: 1, confirmed: 0, current: same });
  }
});

function duplicateFixture(unusedId = 74) {
  const site = preloadBuild();
  const files = site.scripts;
  const keys = [53, 54, 55, 56, 57];
  const rows = keys.map(key => key + ',' + row('static/release/chunks/group-' + key + '.js', key + 21));
  const calls = keys.map(key => 't.A(' + key + ')').join(';');
  files['/table.js'] = file(registration('52,' + row(path, 73) + ',58,' + row(second.slice(7), unusedId)));
  files['/caller.js'] = file(registration(['41,t=>{if(innerWidth<100)t.A(58);else t.A(52);' +
    'if(innerWidth>900){' + calls + '}else{' + calls + '}}', ...rows].join(',')));
  files['/start.js'] = file('addEventListener("load",()=>tools.r(41))' + ' '.repeat(65537));
  return site;
}

test('two local choices for each shared address cannot be selected by target', async t => {
  const { checks, inventory } = await observe(t, duplicateFixture());
  assert.equal(inventory.complete, false);
  assert.equal(inventory.candidates, 12);
  assert.equal(inventory.ambiguous, false); // Unique registration keys can still have multiple callers.
  assert.equal(checks.length, 6);
  assert.equal(checks[0].localStage, 'mapped');
  for (const check of checks.slice(1)) {
    assert.equal(check.callerShares, 'table');
    assert.equal(check.localMatches, 2);
    assert.equal(check.localStage, undefined);
    assert.equal(check.prediction, 'absent');
  }
});

function positionFixture(unusedId = 79) {
  const site = duplicateFixture(unusedId);
  site.scripts['/runtime.js'].body += '\naddEventListener("load",()=>tools.r(41))';
  site.scripts['/start.js'] = file(registration('42,()=>{}').padEnd(65537));
  return site;
}

test('an unused address can conflict even when every request matches one position', async t => {
  const { positions } = await observe(t, positionFixture(74), 'positions');
  assert.equal(positions.complete, true);
  assert.equal(positions.rule, 'reuse');
  assert.equal(positions.checks.length, 6);
  assert(positions.checks.every(row => row.exact === 1));
});

test('after shutdown the bounded inventory and exact caller checks cannot supply missing holds', async t => {
  const { inventory, positions, held } = await observe(t, positionFixture(), 'positions');
  assert.equal(held, 1);
  assert.equal(inventory.complete, false);
  assert.equal(positions.basis, 'extended');
  assert.equal(positions.inventory.parsed, 1);
  assert.equal(positions.complete, true);
  assert.equal(positions.rule, undefined);
  assert.equal(positions.candidates, 12);
  assert.equal(positions.addresses, 7);
  assert.equal(positions.checks.length, 6);
  assert.deepEqual(positions.checks[0], { candidates: 1, stages: ['mapped'], exact: 1 });
  for (const row of positions.checks.slice(1)) {
    assert.equal(row.candidates, 2);
    assert.equal(row.sameKey, true);
    assert.equal(row.exact, 1);
    assert.deepEqual(row.stages.toSorted(), ['mapped', 'requester']);
  }
});

test('a worker refusal leaves only the smaller diagnostic set available', async t => {
  const site = positionFixture();
  site.scripts['/start.js'].body = registration('42,()=>{}').padEnd(262145);
  const { positions } = await observe(t, site, 'positions');
  assert.equal(positions.complete, false);
  assert.equal(positions.inventory.stop, 'file');
  assert.equal(positions.basis, 'original');
  assert.equal(positions.overLimit, 1);
  assert.equal(positions.largest, 262145);
  assert.equal(positions.checks.length, 6);
  assert(positions.checks.every(row => row.exact === 1));
});

test('a conflicting registration beyond the earlier ceiling prevents complete ownership', async t => {
  const site = positionFixture();
  site.scripts['/start.js'].body = registration(' '.repeat(65537) + '58,()=>{}');
  const { positions } = await observe(t, site, 'positions');
  assert.equal(positions.basis, 'extended');
  assert.equal(positions.rule, 'ownership');
  assert.equal(positions.complete, false);
});

test('a computed caller cannot borrow either inactive literal position', async t => {
  const site = positionFixture();
  const caller = site.scripts['/caller.js'];
  caller.body = caller.body.replace('if(innerWidth>900){t.A(53);',
    'if(innerWidth>900){if(innerWidth>2000)t.A(53);else t.A(50+3);');
  const { positions } = await observe(t, site, 'positions');
  assert.equal(positions.complete, true);
  assert.equal(positions.checks[1].candidates, 2);
  assert.equal(positions.checks[1].exact, 0);
  assert.deepEqual(positions.checks[1].stages, ['requester', 'requester']);
});

// Inject malformed bytes only into a simulated snapshot. Malformed
// JavaScript on the page can stop the guest before any pending requests.
test('a worker failure discards earlier large registrations', async t => {
  const body = Buffer.from('page');
  const target = new URL(child, start).href;
  const before = { choices: [], calls: 0, accepted: 0, skipped: 7 };
  const requests = new Map([[start, { received: true }], [target, { type: 'Script', before }]]);
  const deliveries = new Map([[start, body]]);
  for (let i = 0; i < 7; i++) {
    const url = start + i + '.js';
    const entry = i === 5 ? 'const =' : registration((100 + i) + ',t=>{t.A(52)}');
    requests.set(url, { type: 'Script', reason: 'parser', received: true });
    deliveries.set(url, Buffer.from(entry.padEnd(i === 6 ? 164818 : 160000)));
  }
  const finish = watchPositions(t);
  process.emit('pending-pair', start, [target], { url: start, requests, deliveries, startupSnapshot: before },
    { url: start, body, scriptHints: { scripts: [...deliveries.keys()].slice(1) } });
  const { positions } = await finish({ isConnected: () => false });
  assert.equal(positions.inventory.stop, 'worker');
  assert.equal(positions.inventory.detail, 'syntax');
  assert.equal(positions.inventory.at, 6);
  assert.equal(positions.inventory.parsed, 5);
  assert.equal(positions.complete, false);
  assert.equal(positions.basis, 'original');
  assert.equal(positions.calls, 0);
});

function largerInputs(first, size = 160000, last = 164818) {
  const site = positionFixture();
  const declared = [...startup];
  site.scripts['/start.js'] = file(registration(first).padEnd(size));
  for (let i = 1; i < 7; i++) {
    const name = '/extra-' + i + '.js';
    site.scripts[name] = file(registration((100 + i) + ',()=>{}').padEnd(i === 6 ? last : size));
    site.body += '<script src="' + name + '"></script>';
    declared.push(name);
  }
  return { site, declared };
}

test('valid files within the individual cap can still exceed the aggregate budget', async t => {
  const { site, declared } = largerInputs('42,t=>{t.A(58)}');
  const { positions } = await observe(t, site, 'positions', declared);
  assert.equal(positions.bytes, 1124818);
  assert.equal(positions.overLimit, 0);
  assert.equal(positions.inventory.stop, 'total');
  assert.equal(positions.inventory.detail, 'bytes');
  assert.equal(positions.inventory.at, 7);
  assert.equal(positions.inventory.parsed, 6);
  assert.equal(positions.complete, false);
  assert.equal(positions.basis, 'original');
  assert.equal(positions.candidates, 12);
  assert.equal(positions.checks.length, 6);
  assert(positions.checks.every(row => row.exact === 1));
});

test('expanded observation parses seven larger inputs only after shutdown and preserves missing holds', async t => {
  const { site, declared } = largerInputs('42,()=>{}');
  const { positions, inventory, held } = await observe(t, site, 'budget', declared);
  assert.equal(held, 1);
  assert.equal(inventory.complete, false);
  assert.equal(positions.bytes, 1124818);
  assert.equal(positions.inventory.parsed, 7);
  assert.equal(positions.basis, 'extended');
  assert.equal(positions.complete, true);
  assert.equal(positions.rule, undefined);
  assert.equal(positions.candidates, 12);
  assert.equal(positions.checks.length, 6);
  assert(positions.checks.every(row => row.exact === 1));
});

test('expanded observation keeps extra candidates even when the six positions match', async t => {
  const { site, declared } = largerInputs('42,t=>{t.A(58)}');
  const { positions } = await observe(t, site, 'budget', declared);
  assert.equal(positions.complete, true);
  assert.equal(positions.rule, 'entries');
  assert.equal(positions.candidates, 13);
  assert.equal(positions.checks.length, 6);
  assert(positions.checks.every(row => row.exact === 1));
});

for (const mode of ['budget', 'selective']) {
  test(mode + ' observation discards the larger results one byte over its budget', async t => {
    const { site, declared } = largerInputs('42,t=>{t.A(58)}', 180000, 230721);
    const { positions } = await observe(t, site, mode, declared);
    assert.equal(positions.bytes, 1310721);
    assert.equal(positions.inventory.stop, 'total');
    assert.equal(positions.inventory.detail, 'bytes');
    assert.equal(positions.inventory.at, 7);
    assert.equal(positions.inventory.parsed, 6);
    assert.equal(positions.basis, 'original');
    assert.equal(positions.complete, false);
    assert.equal(positions.candidates, 12);
  });
}

// Match the single-request cutoff deterministically with an unsupported
// registration. Do not depend on a particular V8 allocation outcome.
test('expanded observation keeps a single pending call separate from a first-file refusal', async t => {
  const { site, declared } = largerInputs('42,()=>{}');
  site.scripts['/caller.js'] = file(registration('41,t=>{t.A(52)}'));
  for (const path of declared) {
    const size = site.scripts[path].body.length;
    if (size > 65536) site.scripts[path] = file('void 0;'.padEnd(size));
  }
  const { native, inventory, positions } = await observe(t, site, 'budget', declared);
  assert.equal(native, 1);
  assert.equal(inventory.oversized, 7);
  assert.equal(positions.inventory.at, 1);
  assert.equal(positions.inventory.detail, 'unsupported');
  assert.equal(positions.inventory.parsed, 0);
  assert.equal(positions.complete, false);
  assert.equal(positions.basis, 'original');
  assert.deepEqual(positions.checks, [{ candidates: 1, stages: ['mapped'], exact: 1 }]);
});

// #299. Reuse the paired guest. Only the host reading the frozen snapshot
// after shutdown can select the lean worker and the larger aggregate budget.
test('selective observation keeps late calls at the exact budget without upgrading holds', async t => {
  const { site, declared } = largerInputs('42,()=>{}', 180000, 230720);
  const source = denseRegistration(4000).replace(']);', ',6000,t=>t.A(10+42)]);');
  assert(source.indexOf('t.A(') > 65536);
  site.scripts[declared.at(-1)] = file(source.padEnd(230720));
  const { inventory, positions, held } = await observe(t, site, 'selective', declared);
  assert.equal(held, 1);
  assert.equal(inventory.complete, false);
  assert.equal(inventory.calls, 12);
  assert.equal(positions.bytes, 1310720);
  assert.equal(positions.inventory.parsed, 7);
  assert.equal(positions.basis, 'extended');
  assert.equal(positions.complete, true);
  assert.equal(positions.calls, 13);
  assert.equal(positions.candidates, 12);
  assert.equal(positions.rule, undefined);
  assert.equal(positions.checks.length, 6);
  assert(positions.checks.every(row => row.exact === 1));
});

test('selective observation rejects a late conflicting owner despite six matching positions', async t => {
  const { site, declared } = largerInputs('42,()=>{}');
  const source = denseRegistration(4000).replace('4999,t=>', '42,t=>');
  assert(source.indexOf('42,t=>{const value=3999;') > 65536);
  site.scripts[declared.at(-1)] = file(source);
  const { positions } = await observe(t, site, 'selective', declared);
  assert.equal(positions.inventory.parsed, 7);
  assert.equal(positions.complete, false);
  assert.equal(positions.rule, 'ownership');
  assert.equal(positions.checks.length, 6);
  assert(positions.checks.every(row => row.exact === 1));
});
