// #315. Synthetic DNS and TLS in the host. Chromium has no network.
// The server can hold lookups and replies. Only the guest admits requests.
import assert from 'node:assert/strict';
import dns from 'node:dns/promises';
import test from 'node:test';
import { chromium } from '../ilts-04/node_modules/@playwright/test/index.mjs';
import { start, transport } from '../playwright/document-transport.mjs';
import { digest } from './deployed-assets.mjs';
import { trialGuest } from './guest-trial.mjs';
import { singleGuest } from './isolated-launch.mjs';
import { brief, child, denseRegistration, file, registration, row, second } from './module-fixture.mjs';
import {
  checkReplay, checkStartup, configureReplay, declared, fullInventory, overlapSite, overlapWorker, reviewedZip,
} from './startup-overlap.mjs';
import { syncDelivery } from './sync-delivery.mjs';
import { syncGroup } from './sync-group.mjs';

assert.equal(process.env.A11YQUEST_VERIFY_INSTALL, '1', 'This trial requires offline installation in every extraction.');

// Change only the viewport between replays. All branches remain in the
// same fingerprinted source during exploration and replay.
const widths = {
  reverse: 900, missing: 905, position: 910, computed: 920,
  redirect: 930, hidden: 940, extra: 950, late: 960,
};
const key = path => digest(new URL(path, start).href);
const paths = [child, ...Array.from({ length: 5 }, (_, i) => '/_next/static/release/chunks/group-' + i + '.js'), second];

function fixture(n, early, { settled, denseStartup }) {
  const site = overlapSite(true), expected = [...declared];
  fullInventory(site, expected);
  if (settled || denseStartup) {
    // Parallel the previously observed timing without any public content.
    site.body = site.body.replace('async src="/later.js"', 'src="/later.js"');
    for (const path of ['/base.css', '/theme.css', '/nav.css']) {
      site.body = site.body.replace('<body>', '<link rel="stylesheet" href="' + path + '"><body>');
      const headers = { 'content-type': 'text/css', 'content-disposition': 'inline; filename="' + path.slice(1) + '"' };
      const fields = Object.fromEntries(Object.entries(headers).map(([k, v]) => [k, [v]]));
      site.scripts[path] = { body: 'nav{display:block}', headers, fields };
    }
  }
  if (denseStartup) {
    for (const path of ['/part-4.js', '/part-5.js', '/later.js']) {
      site.body = site.body.replace('src="' + path + '"', 'async src="' + path + '"');
    }
    for (const [index, count] of [[4, 2200], [5, 2900]]) {
      const part = site.scripts['/part-' + index + '.js'];
      part.body = denseRegistration(count, index * 10000).padEnd(part.body.length);
    }
  }
  const local = paths.slice(1, 6).map((path, i) => (53 + i) + ',' + row(path.slice(7), 74 + i));
  const calls = ['()=>t.A(52)', ...local.map((_, i) =>
    '()=>innerWidth===' + widths.position + '?t.A(' + (53 + i) + '):t.A(' + (53 + i) + ')')];
  // Keep the same twelve static choices across all sizes. The actual
  // executing position must distinguish both branches for each pair.
  site.scripts['/caller.js'] = file(registration([`41,t=>{
    const calls = [${calls}].slice(0,${n});
    if (innerWidth === ${widths.reverse}) calls.reverse();
    if (innerWidth === ${widths.missing}) calls.pop();
    if (innerWidth === ${widths.computed}) calls[2] = () => t.A(50 + 4);
    if (innerWidth === ${widths.extra}) calls.push(() => t.A(58));
    if (innerWidth < 100) { t.A(50+2); t.A(50+3); t.A(50+5) }
    const first = calls.shift()();
    if (innerWidth === ${widths.late}) { first.then(calls[0]); return }
    const next = () => { for (const call of calls) call() };
    ${early ? 'next()' : 'setTimeout(next,350)'}
  }`, ...local].join(',')));
  site.scripts['/runtime.js'].body += `
    const ready = new Set();
    function reveal(id) {
      ready.add(id);
      if (ready.size !== ${n}) return;
      const a = document.createElement("a");
      a.href = "/article";
      a.textContent = "Field guides";
      if (innerWidth === ${widths.redirect}) a.onclick = e => { e.preventDefault(); location.assign("/other") };
      document.querySelector("nav").appendChild(a);
    }
  `;
  for (const [i, path] of paths.entries()) {
    site.scripts[path] = file(registration((73 + i) + ',()=>reveal(' + (73 + i) + ')'));
  }
  site.article = '<style>@media(width:' + widths.hidden + 'px){h1{display:none}}</style><h1>Field guides</h1>';
  return { site, expected };
}

// #319. Queue the final three large scripts and the last blocking
// script together. Only synthetic server replies are coordinated. No
// worker results, native holds or receipts are supplied by the fixture.
function threePending(t, net, shutdownDelay) {
  const batch = ['/part-4.js', '/part-5.js', '/later.js', '/start.js'];
  const queued = new Map();
  let receipts = 0;
  function release() {
    if (receipts !== 31 || queued.size !== batch.length) return;
    for (const path of batch) queued.get(path)();
    queued.clear();
  }
  const threads = { starts: 0, exits: 0 };
  function observe(worker) {
    threads.starts++;
    worker.once('exit', () => threads.exits++);
    if (shutdownDelay) {
      const terminate = worker.terminate.bind(worker);
      t.mock.method(worker, 'terminate', async () => {
        const code = await terminate();
        await process.getBuiltinModule('node:timers/promises').setTimeout(shutdownDelay);
        return code;
      });
    }
  }
  function attach(session, counts) {
    counts.threads = threads;
    session.on('Network.responseReceived', event => {
      if (event.type === 'Script') { receipts++; release(); }
    });
    net.onLookup = () => {
      if (counts.traffic.requests.length) counts.atLookup ??= { ...threads };
    };
  }
  process.on('worker', observe);
  process.once('trial-assets', attach);
  t.after(() => process.off('worker', observe));
  t.after(() => process.off('trial-assets', attach));
  return (path, send) => {
    if (!batch.includes(path)) return send();
    queued.set(path, send);
    release();
  };
}

function schedule(t, net, paths, { n, width, delay, reverseReplies, missingHold, missingReceipt,
  immediate, settled, beforeHold, denseStartup, shutdownDelay }) {
  const first = width === widths.reverse ? n - 1 : 0;
  const count = width === widths.missing ? n - 1 : width === widths.late ? 1 : n;
  if (!settled && !denseStartup) overlapWorker(t, net, 6, delay, paths[first], beforeHold);
  const startup = denseStartup ? threePending(t, net, shutdownDelay) : net.schedule ?? ((_, send) => send());
  const lookup = dns.lookup.bind(dns);
  // Only the synthetic server waits for the other requests. The guard
  // has no target count, minimum delay or additional time allowance.
  const gate = Promise.withResolvers();
  let hold = false, waiting = false;
  t.mock.method(dns, 'lookup', async (...args) => {
    const answer = await lookup(...args);
    if (hold) {
      hold = false;
      waiting = true;
      await gate.promise;
      waiting = false;
    }
    return answer;
  });
  function attach(session, counts) {
    const flow = counts.traffic = { requests: [], pauses: [], reads: [], replies: [], sent: [], received: [], parsed: [] };
    const index = url => paths.indexOf(new URL(url).pathname);
    session.on('Network.requestWillBeSent', ({ request }) => {
      const i = index(request.url);
      if (i < 0) return;
      flow.requests.push(i);
      if (flow.requests.length === 1) hold = true;
      if (flow.requests.length === 2) flow.pending = waiting && counts.sync?.outcome === 'verified';
      if (flow.requests.length === count) gate.resolve();
    });
    session.once('close', gate.resolve);
    let receipt = false, resume;
    if (missingHold || missingReceipt || immediate || beforeHold) {
      // Suppress one notification or defer its real contents until after
      // another handoff. Never synthesize a request, binding or receipt.
      const emit = session.emit.bind(session);
      t.mock.method(session, 'emit', (name, ...args) => {
        if (beforeHold && name === 'Fetch.requestPaused' && index(args[0].request.url) === first && !receipt) {
          resume = () => emit(name, ...args);
          return true;
        }
        if (missingReceipt && name === 'Network.responseReceived' && index(args[0].response.url) === 1) return true;
        if (name === 'Fetch.requestPaused' && index(args[0].request.url) === 1) {
          if (missingHold) return true;
          if (immediate && !flow.sent.length) {
            session.once('trial-delivery', () => queueMicrotask(() => emit(name, ...args)));
            return true;
          }
        }
        return emit(name, ...args);
      });
    }
    session.on('Fetch.requestPaused', ({ request }) => {
      const i = index(request.url);
      if (i >= 0) flow.pauses.push(i);
      if (i === first) flow.receiptBeforeHold = receipt;
      if (i === 1 && flow.sent.length) flow.laterHold = true;
    });
    const queued = [];
    net.schedule = (path, send) => {
      const i = paths.indexOf(path);
      if (i < 0) return startup(path, send);
      flow.reads.push(i);
      if (counts.sync?.outcome !== 'verified') flow.premature = true;
      const reply = () => { flow.replies.push(i); send(); };
      if (immediate) return reply();
      queued.push(reply);
      if (queued.length === count) {
        if (reverseReplies) queued.reverse();
        for (const respond of queued) respond();
      }
    };
    session.on('trial-delivery', (_, url) => {
      const i = index(url);
      if (i < 0) return;
      flow.sent.push(i);
      if (counts.moduleStage !== 'registered') flow.unchecked = true;
    });
    session.on('Network.responseReceived', ({ response }) => {
      if (response.url.endsWith('/later.js')) {
        receipt = true;
        if (resume) queueMicrotask(resume);
      }
      const i = index(response.url);
      if (i >= 0) flow.received.push(i);
    });
    session.on('Debugger.scriptParsed', ({ url }) => {
      if (url.startsWith('https://') && index(url) >= 0) flow.parsed.push(index(url));
    });
  }
  process.once('trial-assets', attach);
  t.after(() => process.off('trial-assets', attach));
}

function report(t, label, r) {
  t.diagnostic(JSON.stringify({ label, status: r.status ?? r.unassisted?.outcome,
    threads: r.threads, atLookup: r.atLookup, worker: r.parserWorker, inventory: r.inventory,
    reason: r.reason ?? r.unassisted?.reason, boundary: r.boundary, stage: r.moduleStage,
    offlineInstall: r.unassisted ? process.env.A11YQUEST_VERIFY_INSTALL === '1' : undefined,
    rule: r.scriptRule, mapping: r.mappingStage, received: r.idResponses, children: r.firstVisit?.children,
    resolved: r.firstVisit?.resolved, group: r.group, sync: r.sync, flow: r.traffic, ms: r.browserMs ?? r.elapsedMs }));
  assert.equal(r.boundBrowser, true);
  if (r.parserWorker) {
    assert.deepEqual(r.threads, { starts: 1, exits: 1 });
    assert.deepEqual(r.parserWorker, r.threads);
    if (r.atLookup) assert.deepEqual(r.atLookup, r.threads);
  }
  assert.equal(r.traffic.premature, undefined);
  assert.equal(r.traffic.unchecked, undefined);
  assert.doesNotMatch(JSON.stringify([r.group, r.sync, r.traffic]), /https:|\.js|requestId|scriptId|sha256|[a-f\d]{32}/);
}

async function explore(t, n, { early, change, single, ...options } = {}) {
  const { launch, bind, assertClosed } = singleGuest(t, chromium);
  const create = await trialGuest(t, insert => {
    if (single) syncDelivery(insert);
    else syncGroup(insert, { reuse: options.reuse });
    bind(insert);
  });
  const app = create(t), { site, expected } = fixture(n, early, options);
  change?.(site);
  const net = Object.assign(transport(t.mock), structuredClone(site));
  const { token } = await app('explorepreview', brief);
  assert.deepEqual(net.lookups, []);
  schedule(t, net, paths, { n, reverseReplies: true, ...options });
  const result = await app('exploreallow', { token });
  report(t, t.name, result);
  assertClosed();
  await assert.rejects(app('exploreallow', { token }));
  const resources = [...expected, ...Object.keys(site.scripts).filter(path => path.endsWith('.css'))];
  return { app, launch, result, site, expected, resources, net };
}

function complete(r, n, expected, replay, { settled, denseStartup, reuse }) {
  if (replay) assert.equal(r.unassisted.outcome, 'completed');
  else assert.equal(r.status, 'complete');
  assert.equal((r.unassisted ?? r).confirmed.length, 1);
  assert.equal(r.blockedRequests, 0);
  assert.equal(r.preloadReceived, true);
  assert.equal(r.idPauses, 2 + expected.length + n);
  assert.equal(r.idResponses, r.idPauses);
  assert.equal(r.firstVisit.children, n);
  assert.equal(r.firstVisit.resolved ?? 0, n - 1);
  assert.deepEqual(r.group, { observed: n, bound: n, released: n });
  assert.deepEqual(r.handoffs.toSorted(), ['/', ...expected, ...paths.slice(0, n), '/article'].map(key).sort());
  const { traffic } = r;
  const indices = Array.from({ length: n }, (_, i) => i);
  assert.deepEqual(traffic.requests, replay ? indices.toReversed() : indices);
  if (n > 1) assert.equal(traffic.pending, true);
  for (const list of ['pauses', 'reads', 'sent', 'received', 'parsed']) {
    assert.deepEqual(traffic[list].toSorted(), indices, list);
  }
  if (settled) assert.equal(traffic.laterHold, true);
  assert.deepEqual(traffic.replies, replay || settled ? traffic.reads : traffic.reads.toReversed());
  checkStartup(r, settled, denseStartup ? 3 : undefined);
  if (denseStartup) {
    const starts = reuse ? 1 : 7;
    assert.deepEqual(r.atLookup, { starts, exits: starts });
    assert.deepEqual(r.threads, r.atLookup);
    assert.equal(!!r.parserWorker, reuse);
  }
}

async function record(t, n, options = {}) {
  const { settled = false, beforeHold = false, denseStartup } = options;
  const { app, launch, result, site, expected, resources, net } = await explore(t, n, { ...options, immediate: settled });
  complete(result, n, resources, false, options);
  assert.equal(result.traffic.receiptBeforeHold, settled || beforeHold);
  assert.deepEqual(net.requests.toSorted(), ['/', ...resources, ...paths.slice(0, n), '/article'].sort());
  assert.equal(net.lookups.length, 1 + net.requests.length);
  const [action] = result.confirmed;
  assert.equal(action.input, 'click');
  assert.equal(action.navigation.area, 'header');
  assert.equal(action.url, start + 'article');
  assert.equal(action.shows.name, 'Field guides');
  const saved = await app('approve', { token: result.approve });
  const extract = reviewedZip(t, app, saved);
  return async (label, { change, width = widths.reverse, delay, reject = false, missingReceipt, shutdownDelay } = {}) => {
    const { cwd, plan } = await extract();
    assert.equal(Object.keys(plan.scripts[0]).length, 36 + n + (n - 1));
    for (const path of [...expected, ...paths.slice(0, n)]) {
      assert.match(plan.scripts[0][key(path)], /^inline:[a-f0-9]{64}$/);
    }
    const copy = structuredClone(site);
    change?.(copy);
    configureReplay(cwd, copy, launch, width, [
      "import dns from 'node:dns/promises';",
      'const widths = ' + JSON.stringify(widths) + ';',
      'const overlapWorker = ' + overlapWorker + ';',
      'const threePending = ' + threePending + ';',
      '(' + schedule + ')(t, state, ' + JSON.stringify(paths) + ', ' + JSON.stringify({
        n, width, delay, settled, immediate: settled, missingReceipt, beforeHold, denseStartup, shutdownDelay,
      }) + ');',
    ]);
    const replay = await checkReplay(cwd, reject, r => report(t, label, r));
    if (reject) return replay;
    complete(replay, n, resources, true, options);
    assert.equal(replay.traffic.receiptBeforeHold, settled || beforeHold);
  };
}

for (let n = 1; n <= 6; n++) {
  test('bounded startup and fresh ZIP with ' + n + ' dynamic scripts', async t => {
    const replay = await record(t, n);
    await replay('reverse ' + n);
  });
}

test('six overlapping scripts after all startup receipts', async t => {
  const replay = await record(t, 6, { settled: true });
  await replay('reverse after all receipts');
  const lost = await replay('one missing receipt', { reject: true, missingReceipt: true });
  assert.equal(lost.group.stop, 'incomplete');
  assert.equal(lost.firstVisit.children, 6);
  assert.equal(lost.traffic.received.length, 5);
  assert(!lost.handoffs.includes(key('/article')));
});

test('last startup receipt between request and first hold', async t => {
  const replay = await record(t, 6, { beforeHold: true });
  await replay('reverse after intervening receipt');
});

// Move a mapping to the final startup input. Call count and original
// target stay identical. Only the eligible choices change.
function moveMapping(site) {
  const table = site.scripts['/table.js'];
  table.body = table.body.replace(',58,' + row(second.slice(7), 79), '');
  site.scripts['/later.js'].body = registration('58,' + row(second.slice(7), 79)).padEnd(65537);
}

test('ZIP rejects a new mapped address below the group cap', async t => {
  const replay = await record(t, 2);
  const extra = await replay('third address', { reject: true, width: widths.extra });
  assert.equal(extra.scriptRule, 'address');
  assert(!extra.traffic.reads.includes(6));
});

for (const [label, options, outcome] of [
  ['during the wait', { early: true }, 'newRequest'],
  ['late startup', { delay: 300 }, 'expired'],
  ...[false, true].map(beforeHold => ['new prediction ' + (beforeHold ? 'before' : 'after') + ' first hold',
    { beforeHold, change: moveMapping }, 'inventory']),
  ['single-file control', { single: true }, 'verified'],
  ['missing sibling hold', { missingHold: true }, 'verified'],
  ['wrong sibling registration', { change: s => {
    s.scripts[paths[1]].body = registration('73,()=>{}');
  } }, 'verified'],
]) {
  test(label + ' prevents approval', async t => {
    const { result: r } = await explore(t, 2, options);
    assert.equal(r.status, 'interrupted');
    assert.equal(r.approve, undefined);
    assert.deepEqual(r.confirmed, []);
    assert.equal(r.sync.outcome, outcome);
    assert(!r.handoffs.includes(key('/article')));
    if (outcome === 'verified') assert.equal(r.traffic.pending, true);
    if (outcome === 'inventory') {
      assert.equal(r.traffic.receiptBeforeHold, options.beforeHold);
      assert.equal(r.sync.initial.inventory.calls, r.sync.inventory.calls);
      assert.equal(r.sync.initial.inventory.candidates, 11);
      assert.equal(r.sync.inventory.candidates, 12);
      assert.equal(r.sync.inventory.stop, undefined);
      assert.deepEqual(r.traffic.reads, []);
    } else if (options.change) {
      assert.equal(r.moduleStage, 'registration');
      assert.deepEqual(r.traffic.replies, [1, 0]);
    } else if (options.missingHold) {
      assert.deepEqual(r.traffic.pauses, [0]);
      assert(!r.traffic.reads.includes(1));
    } else assert.deepEqual(r.traffic.reads, []);
    assert(!r.handoffs.includes(key(paths[1])));
    assert(!r.traffic.parsed.includes(1));
  });
}

test('independent fingerprints in six-file ZIP', async t => {
  await fingerprints(await record(t, 6));
});

async function fingerprints(replay) {
  async function refuse(label, path, change) {
    const r = await replay(label, { reject: true, change });
    assert.equal(r.scriptRule, 'response');
    assert(!r.handoffs.includes(key(path)));
    assert(!r.traffic.parsed.includes(paths.indexOf(path)));
    assert(!r.handoffs.includes(key('/article')));
    if (paths.includes(path)) assert.equal(r.traffic.reads.length, 6);
    else assert.deepEqual(r.traffic.reads, []);
  }
  for (const [i, path] of paths.slice(0, 6).entries()) {
    await refuse('changed ' + i, path, s => { s.scripts[path].body += ' '; });
  }
  for (const [header, value] of [['content-type', 'Text/JavaScript'], ['content-disposition', 'INLINE']]) {
    await refuse(header, paths[2], s => {
      const script = s.scripts[paths[2]];
      script.headers[header] = value;
      script.fields[header] = [value];
    });
  }
  await refuse('outstanding input', '/later.js', s => { s.scripts['/later.js'].body += ' '; });
  await replay('unchanged after substitutions');
}

test('fresh membership, positions, interaction and destination in six-file ZIP', async t => {
  await membership(await record(t, 6), { delay: 300 });
});

async function membership(replay, deadline) {
  const deny = (label, width) => replay(label, { reject: true, width });
  const missing = await deny('missing', widths.missing);
  assert.equal(missing.scriptRule, 'missing');
  assert.equal(missing.firstVisit.children, 5);
  const extra = await deny('seventh', widths.extra);
  assert.equal(extra.group.stop, 'limit');
  assert(!extra.traffic.reads.includes(6));
  const changed = await deny('different position', widths.position);
  assert.equal(changed.scriptRule, 'position');
  assert(!changed.traffic.reads.includes(1));
  const computed = await deny('unresolved call', widths.computed);
  assert.equal(computed.mappingStage, 'position');
  assert(!computed.traffic.reads.includes(2));
  const late = await deny('after first handoff', widths.late);
  assert.equal(late.group.stop, 'late');
  assert.deepEqual(late.traffic.reads, [0]);
  const expired = await replay('late startup', { reject: true, ...deadline });
  assert.equal(expired.sync.outcome, 'expired');
  assert.equal(expired.atLookup, undefined);
  assert.deepEqual(expired.traffic.reads, []);
  const other = await deny('changed click', widths.redirect);
  assert.equal(other.boundary, 'navigation');
  assert.equal(other.firstVisit.children, 6);
  assert(!other.handoffs.includes(key('/other')));
  const hidden = await deny('hidden result', widths.hidden);
  assert.equal(hidden.unassisted.reason, 'outcome');
  assert.equal(hidden.firstVisit.children, 6);
  assert(hidden.handoffs.includes(key('/article')));
  await replay('unchanged after refusals');
}

// Alternate which strategy runs first. A safe deadline stop is an
// observation in these pairs. The ZIP tests below require actual success.
const dense = { denseStartup: true, reuse: true };
for (let pair = 1; pair <= 5; pair++) {
  for (const reuse of pair % 2 ? [false, true] : [true, false]) {
    test('guest worker comparison ' + pair + (reuse ? ' reused' : ' per file'), async t => {
      const options = { ...dense, reuse };
      const { result: r, resources } = await explore(t, 6, options);
      assert.equal(r.sync.admitted, 35);
      assert.equal(r.sync.outstanding, 3);
      assert.equal(r.sync.initial.inventory.confirmed, 32);
      if (r.status === 'complete') {
        complete(r, 6, resources, false, options);
      } else {
        assert.equal(r.sync.outcome, 'expired');
        assert.equal(r.atLookup, undefined);
        assert.deepEqual(r.traffic.reads, []);
        assert.equal(r.approve, undefined);
        assert.deepEqual(r.confirmed, []);
      }
    });
  }
}

test('guest worker dense startup and fresh ZIP', async t => {
  const replay = await record(t, 6, dense);
  await replay('reverse dense startup');
  await fingerprints(replay);
  await membership(replay, { shutdownDelay: 300 });
  const lost = await replay('one missing receipt', { reject: true, missingReceipt: true });
  assert.equal(lost.group.stop, 'incomplete');
  assert.equal(lost.traffic.received.length, 5);
});

for (const [label, options, outcome] of [
  ['additional request', { early: true }, 'newRequest'],
  ['delayed worker shutdown', { shutdownDelay: 300 }, 'expired'],
  ['new prediction', { change: moveMapping }, 'inventory'],
]) {
  test('guest worker refuses ' + label, async t => {
    const { result: r } = await explore(t, 6, { ...dense, ...options });
    assert.equal(r.status, 'interrupted');
    assert.equal(r.sync.outcome, outcome);
    assert.equal(r.approve, undefined);
    assert.deepEqual(r.confirmed, []);
    assert.equal(r.atLookup, undefined);
    assert.deepEqual(r.traffic.reads, []);
  });
}
