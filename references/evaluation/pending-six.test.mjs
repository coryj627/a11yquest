import assert from 'node:assert/strict';
import test from 'node:test';
import { start, transport } from '../playwright/document-transport.mjs';
import { pairedTrial } from './first-visit.mjs';
import { trialGuest } from './guest-trial.mjs';
import { brief, child, file, path, preloadBuild, registration, row, second, startup } from './module-fixture.mjs';
import { describeRequest, requestMapping } from './module-mappings.mjs';
import { stopBeforeDynamic, watchSix } from './pending-pair.mjs';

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

async function observe(t, site) {
  const create = await trialGuest(t, insert => {
    pairedTrial(insert);
    stopBeforeDynamic(insert);
    // Omit five native markers in the fixture. No production event or
    // timing changes. Only the first hold can establish route identity.
    insert('interactive', '    const fields = event.responseHeaders?.filter(h => h.name.toLowerCase() === marker);',
      '    if (event.resourceType === "Script" && !' + JSON.stringify([...startup, child]) +
      '.includes(new URL(event.request.url).pathname)) return;');
  });
  const net = Object.assign(transport(t.mock), site);
  const app = create(t);
  const { token } = await app('explorepreview', brief);
  assert.deepEqual(net.lookups, []);
  const finish = watchSix(t);
  const visit = await app('exploreallow', { token });
  const report = finish();
  t.diagnostic(JSON.stringify(report));
  assert.equal(visit.status, 'interrupted');
  assert.equal(visit.approve, undefined);
  assert.deepEqual(visit.confirmed, []);
  assert.deepEqual(net.requests.sort(), ['/', ...startup].sort());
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

test('two local choices for each shared address cannot be selected by target', async t => {
  const site = preloadBuild();
  const files = site.scripts;
  const keys = [53, 54, 55, 56, 57];
  const rows = keys.map(key => key + ',' + row('static/release/chunks/group-' + key + '.js', key + 21));
  const calls = keys.map(key => 't.A(' + key + ')').join(';');
  files['/table.js'] = file(registration('52,' + row(path, 73) + ',58,' + row(second.slice(7), 74)));
  files['/caller.js'] = file(registration(['41,t=>{if(innerWidth<100)t.A(58);else t.A(52);' +
    'if(innerWidth>900){' + calls + '}else{' + calls + '}}', ...rows].join(',')));
  files['/start.js'] = file('addEventListener("load",()=>tools.r(41))' + ' '.repeat(65537));
  const { checks, inventory } = await observe(t, site);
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
