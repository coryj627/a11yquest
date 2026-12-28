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
import { queueJourney } from './queue-journey.mjs';
import { syncGroup } from './sync-group.mjs';

assert.equal(process.env.A11YQUEST_VERIFY_INSTALL, '1', 'This trial requires offline installation in every extraction.');

// Change only the viewport between replays. All branches remain in the
// same fingerprinted source during exploration and replay.
const widths = {
  reverse: 900, missing: 905, position: 910, computed: 920,
  redirect: 930, hidden: 940, extra: 950, late: 960,
};
const destination = '/calendar';
const documents = guided => guided ? ['/article', destination] : ['/article'];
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
  observeThreads(t, net, shutdownDelay, () => { receipts++; release(); });
  return (path, send) => {
    if (!batch.includes(path)) return send();
    queued.set(path, send);
    release();
  };
}

function observeThreads(t, net, shutdownDelay, received) {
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
    if (received) session.on('Network.responseReceived', event => {
      if (event.type === 'Script') received();
    });
    net.onLookup = () => {
      const flow = counts.traffic;
      if (!flow.requests.length) return;
      counts.atLookup ??= { ...threads };
      flow.holdsAtLookup ??= flow.pauses.length;
      if (counts.sync?.outcome !== 'verified') flow.premature = true;
    };
  }
  process.on('worker', observe);
  process.once('trial-assets', attach);
  t.after(() => process.off('worker', observe));
  t.after(() => process.off('trial-assets', attach));
}

function schedule(t, net, paths, { n, width, delay, reverseReplies, missingHold, missingReceipt,
  immediate, settled, beforeHold, denseStartup, shutdownDelay, reuse, reverseHolds, natural }) {
  const first = width === widths.reverse ? n - 1 : 0;
  const count = width === widths.missing ? n - 1 : width === widths.late ? 1 : n;
  if (!settled && !denseStartup) overlapWorker(t, net, 6, delay, paths[first], beforeHold);
  if (settled && reuse) observeThreads(t, net, shutdownDelay);
  const startup = denseStartup ? threePending(t, net, shutdownDelay) : net.schedule ?? ((_, send) => send());
  const lookup = dns.lookup.bind(dns);
  // Only the synthetic server waits for the other requests. The guard
  // has no target count, minimum delay or additional time allowance.
  const gate = Promise.withResolvers();
  let hold = false, waiting = false;
  if (!natural) t.mock.method(dns, 'lookup', async (...args) => {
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
    if (missingHold || missingReceipt || immediate || beforeHold || reverseHolds) {
      const held = [];
      // Suppress one notification or defer its real contents until after
      // another handoff. Never synthesize a request, binding or receipt.
      const emit = session.emit.bind(session);
      t.mock.method(session, 'emit', (name, ...args) => {
        if (beforeHold && name === 'Fetch.requestPaused' && index(args[0].request.url) === first && !receipt) {
          resume = () => emit(name, ...args);
          return true;
        }
        if (missingReceipt && name === 'Network.responseReceived' && index(args[0].response.url) === 1) return true;
        if (name === 'Fetch.requestPaused' && index(args[0].request.url) === first && missingHold === 'first') return true;
        if (name === 'Fetch.requestPaused' && index(args[0].request.url) === 1) {
          if (missingHold === true) return true;
          if (immediate && !flow.sent.length) {
            session.once('trial-delivery', () => queueMicrotask(() => emit(name, ...args)));
            return true;
          }
        }
        if (reverseHolds && name === 'Fetch.requestPaused' && index(args[0].request.url) >= 0) {
          held.push(args);
          if (held.length === count) {
            flow.originalPauses = held.map(([event]) => index(event.request.url));
            for (const original of held.reverse()) emit(name, ...original);
          }
          return true;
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
      if (immediate || natural) return reply();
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
    confirmed: (r.unassisted ?? r).confirmed.length,
    reason: r.reason ?? r.unassisted?.reason, boundary: r.boundary, stage: r.moduleStage,
    offlineInstall: r.unassisted ? process.env.A11YQUEST_VERIFY_INSTALL === '1' : undefined,
    nativeStop: r.idStop, rule: r.scriptRule, mapping: r.mappingStage, received: r.idResponses, children: r.firstVisit?.children,
    resolved: r.firstVisit?.resolved, group: r.group, sync: r.sync, flow: r.traffic, ms: r.browserMs ?? r.elapsedMs }));
  assert.equal(r.boundBrowser, true);
  if (r.parserWorker) {
    // A changed startup fingerprint can stop the guest before the first
    // large input starts. Every worker that did start must have exited.
    const starts = r.threads.starts;
    if (starts === 0) {
      assert.equal(r.scriptRule, 'response');
      assert.equal(r.inventory.parsed, 0);
      assert.equal(r.atLookup, undefined);
    } else assert.equal(starts, 1);
    assert.equal(r.threads.exits, starts);
    assert.deepEqual(r.parserWorker, r.threads);
    if (r.atLookup) assert.deepEqual(r.atLookup, r.threads);
  }
  assert.equal(r.traffic.premature, undefined);
  assert.equal(r.traffic.unchecked, undefined);
  assert.doesNotMatch(JSON.stringify([r.group, r.sync, r.traffic]), /https:|\.js|requestId|scriptId|sha256|[a-f\d]{32}/);
}

async function explore(t, n, { early, change, single, guided, input = brief, ...options } = {}) {
  const { launch, bind, assertClosed } = singleGuest(t, chromium);
  const create = await trialGuest(t, insert => {
    if (single) syncDelivery(insert);
    else syncGroup(insert, { reuse: options.reuse, queue: options.queue });
    if (guided) queueJourney(insert);
    bind(insert);
  });
  const app = create(t), { site, expected } = fixture(n, early, options);
  change?.(site);
  const net = Object.assign(transport(t.mock), structuredClone(site));
  const { token, tasks, remaining } = await app('explorepreview', input);
  if (input !== brief) {
    assert.deepEqual(tasks, input.brief.split('\n'));
    assert.deepEqual(remaining.map(item => item.kind), stages);
  }
  assert.deepEqual(net.lookups, []);
  schedule(t, net, paths, { n, reverseReplies: true, ...options });
  const result = await app('exploreallow', { token });
  report(t, t.name, result);
  assertClosed();
  await assert.rejects(app('exploreallow', { token }));
  const resources = [...expected, ...Object.keys(site.scripts).filter(path => path.endsWith('.css'))];
  return { app, launch, result, site, expected, resources, net };
}

function complete(r, n, expected, replay, { settled, denseStartup, reuse, queue, early, natural, guided }) {
  if (replay) assert.equal(r.unassisted.outcome, 'completed');
  else assert.equal(r.status, 'complete');
  assert.equal((r.unassisted ?? r).confirmed.length, guided ? 5 : 1);
  if (guided) {
    if (replay) assert.equal(r.commandCount, 6);
    else assert.deepEqual(r.confirmed.map(step => step.check), checks);
    assert.equal(r.firstVisit.documents, 3);
  }
  assert.equal(r.blockedRequests, 0);
  assert.equal(r.preloadReceived, true);
  assert.equal(r.idPauses, 1 + documents(guided).length + expected.length + n);
  assert.equal(r.idResponses, r.idPauses);
  assert.equal(r.firstVisit.children, n);
  assert.equal(r.firstVisit.resolved ?? 0, n - 1);
  assert.deepEqual(r.group, { observed: n, bound: n, released: n });
  assert.deepEqual(r.handoffs.toSorted(), ['/', ...expected, ...paths.slice(0, n), ...documents(guided)].map(key).sort());
  const { traffic } = r;
  const indices = Array.from({ length: n }, (_, i) => i);
  assert.deepEqual(traffic.requests, replay ? indices.toReversed() : indices);
  const burst = queue && early;
  if (burst) {
    assert.equal(r.sync.queued, n);
    assert.equal(traffic.holdsAtLookup, n);
    assert.deepEqual(r.atLookup, { starts: 1, exits: 1 });
    if (traffic.originalPauses) assert.deepEqual(traffic.pauses, traffic.originalPauses.toReversed());
  } else if (n > 1) assert.equal(traffic.pending, true);
  for (const list of ['pauses', 'reads', 'sent', 'received', 'parsed']) {
    assert.deepEqual(traffic[list].toSorted(), indices, list);
  }
  if (settled && !burst && n > 1) assert.equal(traffic.laterHold, true);
  assert.deepEqual(traffic.replies, natural || replay || (settled && !burst) ? traffic.reads : traffic.reads.toReversed());
  checkStartup(r, settled, denseStartup ? 3 : undefined);
  if (denseStartup) {
    const starts = reuse ? 1 : 7;
    assert.deepEqual(r.atLookup, { starts, exits: starts });
    assert.deepEqual(r.threads, r.atLookup);
    assert.equal(!!r.parserWorker, reuse);
  }
}

async function record(t, n, options = {}) {
  const { settled = false, beforeHold = false, denseStartup, reuse } = options;
  const immediate = settled && !options.early;
  const { app, launch, result, site, expected, resources, net } = await explore(t, n, { ...options, immediate });
  complete(result, n, resources, false, options);
  assert.equal(result.traffic.receiptBeforeHold, settled || beforeHold);
  assert.deepEqual(net.requests.toSorted(), ['/', ...resources, ...paths.slice(0, n), ...documents(options.guided)].sort());
  assert.equal(net.lookups.length, 1 + net.requests.length);
  const [action] = result.confirmed;
  assert.equal(action.input, 'click');
  assert.equal(action.navigation.area, 'header');
  assert.equal(action.url, start + 'article');
  assert.equal(action.shows.name, 'Field guides');
  if (options.guided) {
    assert.deepEqual(result.confirmed.map(step => step.control.name),
      ['Field guides', 'Calendar Dialog', 'Compact', 'Preview Dialog', 'Proceed']);
    assert.equal(result.confirmed[1].shows.name, 'Calendar Dialog');
    assert.deepEqual(result.confirmed[1].navigation, { area: 'side', section: 'Widgets' });
    assert.equal(result.confirmed[1].url, new URL(destination, start).href);
    assert.equal(result.confirmed[2].choice.heading, 'Calendar Dialog');
    assert.deepEqual(result.confirmed.at(-1).within, { role: 'dialog', name: 'Guide notes' });
  }
  const saved = await app('approve', { token: result.approve });
  if (options.guided) {
    const handoff = app.handoff(saved.key);
    assert.deepEqual(handoff.steps.at(-1).transition.hides, result.confirmed[3].shows);
  }
  const extract = reviewedZip(t, app, saved, 1 + documents(options.guided).length);
  return async (label, { change, width = widths.reverse, reject = false, confirmed = 0, setup = false, ...faults } = {}) => {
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
      'const observeThreads = ' + observeThreads + ';',
      '(' + schedule + ')(t, state, ' + JSON.stringify(paths) + ', ' + JSON.stringify({
        ...faults, n, width, settled, immediate, beforeHold, denseStartup, reuse, natural: options.natural,
      }) + ');',
    ]);
    const steps = plan.steps.map(step => step.path);
    const replay = await checkReplay(cwd, reject, r => report(t, label, r), steps.slice(0, confirmed));
    if (options.guided) {
      const { unassisted } = replay;
      assert.equal(replay.reviewKey, plan.reviewKey);
      assert.equal(replay.modelCalls, 0);
      assert.equal(replay.attempt, 1);
      if (reject) {
        assert.equal(unassisted.stoppedAt, setup ? 'setup' : steps[confirmed]);
        assert.deepEqual(unassisted.unreached, steps.slice(setup ? 0 : confirmed + 1));
      } else {
        assert.deepEqual(unassisted.confirmed, steps);
        assert.equal(unassisted.stoppedAt, undefined);
      }
    }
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

async function membership(replay, deadline, { queue = false } = {}) {
  function unread(result, index) {
    if (queue) {
      assert.equal(result.sync.queued, 6);
      withheld(result);
    } else assert(!result.traffic.reads.includes(index));
  }
  const deny = (label, width) => replay(label, { reject: true, width });
  const missing = await deny('missing', widths.missing);
  assert.equal(missing.scriptRule, 'missing');
  assert.equal(missing.firstVisit.children, 5);
  const extra = await deny('seventh', widths.extra);
  assert.equal(extra.group.stop, 'limit');
  unread(extra, 6);
  const changed = await deny('different position', widths.position);
  assert.equal(changed.scriptRule, 'position');
  unread(changed, 1);
  const computed = await deny('unresolved call', widths.computed);
  assert.equal(computed.mappingStage, 'position');
  unread(computed, 2);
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

function refusedStartup(r, outcome) {
  assert.equal(r.status, 'interrupted');
  assert.equal(r.sync.outcome, outcome);
  assert.equal(r.approve, undefined);
  assert.deepEqual(r.confirmed, []);
  withheld(r);
}

function withheld(r) {
  assert.equal(r.atLookup, undefined);
  assert.deepEqual(r.traffic.sent, []);
  assert.deepEqual(r.traffic.parsed, []);
  assert.deepEqual(r.traffic.reads, []);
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
      } else refusedStartup(r, 'expired');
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
    refusedStartup(r, outcome);
  });
}

// #323. Issue the predicted calls in the same task, with all startup
// receipts present. The first run and replay use unmodified native holds.
const burst = { queue: true, reuse: true, early: true, settled: true };
for (let n = 1; n <= 6; n++) {
  test('early group ' + n + ' files and reversed ZIP', async t => {
    const replay = await record(t, n, burst);
    await replay('early reversed ' + n);
  });
}

test('early group checks each ZIP fingerprint and rejects wrong membership, call or outcome', async t => {
  const replay = await record(t, 6, burst);
  await replay('reversed holds', { reverseHolds: true });
  await fingerprints(replay);
  await membership(replay, { shutdownDelay: 300 }, burst);
});

test('early group blocks every lookup if a hold is missing and requires every receipt', async t => {
  const replay = await record(t, 6, burst);
  for (const missingHold of [true, 'first']) {
    const missing = await replay('missing hold ' + missingHold, { reject: true, missingHold });
    assert.equal(missing.sync.queued, 6);
    // The individual browser hold and the group have independent clocks.
    if (missing.sync.outcome === 'cancelled') assert.equal(missing.idStop, 'timeout');
    else assert.equal(missing.sync.outcome, 'expired');
    assert.equal(missing.traffic.pauses.length, 5);
    withheld(missing);
  }
  const lost = await replay('missing receipt', { reject: true, missingReceipt: true });
  assert.equal(lost.group.stop, 'incomplete');
  assert.equal(lost.traffic.received.length, 5);
  assert(!lost.handoffs.includes(key('/article')));
});

test('early group requires reviewed addresses even below the cap', async t => {
  const replay = await record(t, 2, burst);
  const extra = await replay('unreviewed third', { reject: true, width: widths.extra });
  assert.equal(extra.scriptRule, 'address');
  withheld(extra);
});

test('early group requires registration before each delivery', async t => {
  const { result: r } = await explore(t, 2, { ...burst, change: site => {
    site.scripts[paths[1]].body = registration('73,()=>{}');
  } });
  assert.equal(r.status, 'interrupted');
  assert.equal(r.approve, undefined);
  assert.deepEqual(r.confirmed, []);
  assert.equal(r.moduleStage, 'registration');
  assert(!r.traffic.sent.includes(1));
  assert(!r.traffic.parsed.includes(1));
});

for (const [label, options, outstanding] of [
  ['disabled', { ...burst, queue: false }, 0],
  ['three missing startup receipts', { ...dense, early: true, queue: true }, 3],
]) {
  test('early group refuses second request with ' + label, async t => {
    const { result: r } = await explore(t, 2, options);
    refusedStartup(r, 'newRequest');
    assert.equal(r.sync.outstanding, outstanding);
    assert.equal(r.sync.queued, undefined);
  });
}

test('early group with immediate server replies and unmodified browser notifications', async t => {
  const replay = await record(t, 6, { ...burst, natural: true });
  await replay('ungated reversed six');
});

// Reorder three genuine notifications so the browser holds the second
// script while a third request is still unobserved. Do not invent a hold.
test('early group closes at the first hold even when a sibling pauses first', async t => {
  function deferThird(session) {
    const emit = session.emit.bind(session);
    let third;
    const pauses = new Map();
    t.mock.method(session, 'emit', (name, ...args) => {
      if (!['Network.requestWillBeSent', 'Fetch.requestPaused'].includes(name)) return emit(name, ...args);
      const i = paths.indexOf(new URL(args[0].request.url).pathname);
      if (i < 0) return emit(name, ...args);
      if (name === 'Network.requestWillBeSent') {
        if (i !== 2) return emit(name, ...args);
        third = args;
      } else pauses.set(i, args);
      if (third && pauses.size === 3) {
        emit('Fetch.requestPaused', ...pauses.get(1));
        emit('Network.requestWillBeSent', ...third);
      }
      return true;
    });
  }
  process.once('trial-assets', deferThird);
  t.after(() => process.off('trial-assets', deferThird));
  const { result: r } = await explore(t, 3, burst);
  refusedStartup(r, 'newRequest');
  assert.equal(r.sync.queued, 2);
  assert.deepEqual(r.traffic.pauses, [1]);
  assert.deepEqual(r.traffic.requests, [0, 1, 2]);
});

for (const [label, notification, fault] of [
  ['another frame', 'Network.requestWillBeSent', event => { event.frameId += '-changed'; }],
  ['another document', 'Network.requestWillBeSent', event => { event.loaderId += '-changed'; }],
  ['unrelated traffic', 'Network.requestWillBeSent', event => { event.type = 'Fetch'; }],
  ['missing caller', 'Network.requestWillBeSent', event => { delete event.initiator.stack; }],
  ['wrong native identity', 'Fetch.requestPaused', event => { event.networkId += '-changed'; }],
]) {
  test('early group refuses ' + label + ' before lookup', async t => {
    function disturb(session) {
      session.prependListener(notification, event => {
        if (new URL(event.request.url).pathname === paths[1]) fault(event);
      });
    }
    process.once('trial-assets', disturb);
    t.after(() => process.off('trial-assets', disturb));
    const { result: r } = await explore(t, 2, burst);
    assert.equal(r.status, 'interrupted');
    assert.equal(r.approve, undefined);
    assert.deepEqual(r.confirmed, []);
    assert.equal(r.sync.initial.inventory.confirmed, 35);
    if (notification === 'Fetch.requestPaused') {
      assert.equal(r.sync.queued, 2);
      assert.equal(r.idStop, 'observer');
    } else assert.equal(r.sync.queued, 1);
    withheld(r);
  });
}

// #325. Only the initial document can load application scripts.
const journey = { url: brief.url, brief: [
  brief.brief,
  'Activate Calendar Dialog under Widgets in the side navigation',
  'Pick Compact under the Calendar Dialog heading',
  'Activate Preview Dialog',
  'Activate Proceed',
].join('\n') };
const checks = ['destination', 'destination', 'selected', 'dialog', 'dismiss'];
const stages = ['link', 'link', 'choice', 'launcher', 'dialogAction'];

function pages(site) {
  site.article = '<style>@media(width:971px){aside{display:none}}</style>' +
    '<h1>Field guides</h1><aside><nav aria-label="Guide"><div role="group" aria-label="Widgets">' +
    '<a href="/calendar">Calendar Dialog</a></div></nav></aside>';
  site.scripts[destination] = { body: '<style>@media(width:972px){label{display:none}}' +
    '@media(width:973px){[command="show-modal"]{display:none}}' +
    '@media(width:974px){dialog button{display:none}}' +
    'dialog .back{display:none}@media(width:975px){dialog .back{display:block}dialog .next{display:none}}' +
    '</style><main><section aria-labelledby="view"><h1 id="view">Calendar Dialog</h1>' +
    '<label><input type="radio" name="mode">Compact</label></section>' +
    '<button type="button" aria-haspopup="dialog" aria-controls="help" commandfor="help" command="show-modal">Preview Dialog</button>' +
    '<dialog id="help" aria-label="Guide notes"><button type="button" class="back" commandfor="help" command="close">Back</button>' +
    '<button type="button" class="next" commandfor="help" command="close">Proceed</button></dialog></main>' };
}

function changeFinal(site, original, replacement) {
  const page = site.scripts[destination];
  assert.equal(page.body.split(original).length, 2);
  page.body = page.body.replace(original, replacement);
}

const guided = { ...burst, natural: true, input: journey, guided: true, change: pages };
test('queued journey through a native dialog and fresh ZIP', async t => {
  const replay = await record(t, 6, guided);
  await replay('reversed through dialog');
  // Identical HTML and script pins. Only the browser viewport changes.
  for (const [width, action, confirmed] of [
    [971, 'side link', 1], [972, 'selection', 2], [973, 'launcher', 3],
    [974, 'all modal focus targets', 3], [975, 'requested dismissal only', 4],
  ]) {
    const stopped = await replay('hidden ' + action, { reject: true, width, confirmed });
    assert.equal(stopped.firstVisit.children, 6);
    assert.equal(stopped.firstVisit.documents, confirmed > 1 ? 3 : 2);
    assert.equal(stopped.scriptRule, undefined);
    assert.equal(stopped.unassisted.reason, width === 974 ? 'outcome' : 'identity');
  }
});

test('queued journey refuses changed fingerprints on all three documents and the dependency', async t => {
  const replay = await record(t, 6, guided);
  for (const [label, path, change, confirmed] of [
    ['new initial markup', '/', s => { s.body += ' '; }, 0],
    ['changed child', child, s => { s.scripts[child].body += ' '; }, 0],
    ['changed side link', '/article', s => { s.article = s.article.replace('/calendar', '/other'); }, 0],
    ['changed dialog command', destination, s =>
      changeFinal(s, 'command="close">Proceed', 'command="request-close">Proceed'), 1],
  ]) {
    const r = await replay(label, { reject: true, change, confirmed, setup: path === '/' || path === child });
    assert.equal(r.scriptRule, 'response');
    assert(!r.handoffs.includes(key(path)));
    assert(!r.handoffs.includes(key('/other')));
  }
  await replay('unchanged after route refusals');
});

for (const [label, enabled, alter, count, reason] of [
  ['one-link control', false, () => {}, 1, 'boundary'],
  ['unnamed section', true, site => changeFinal(site, ' aria-labelledby="view"', ''), 2, 'choiceScope'],
  ['wrong navigation section', true, site => { site.article = site.article.replace('Widgets', 'Other'); }, 1, 'missing'],
  ['dialog with a form', true, site => changeFinal(site, '</dialog>', '<form></form></dialog>'), 3, 'dismiss'],
]) {
  test('queued journey stops at ' + label, async t => {
    const { result: r } = await explore(t, 6, {
      ...guided, guided: enabled, change: site => { pages(site); alter(site); },
    });
    assert.equal(r.status, 'interrupted');
    assert.equal(r.approve, undefined);
    assert.deepEqual(r.confirmed.map(step => step.check), checks.slice(0, count));
    assert.equal(r.firstVisit.children, 6);
    assert.equal(r.reason, reason);
    if (!enabled) assert(!r.handoffs.includes(key(destination)));
  });
}

for (const page of ['middle', 'final']) {
  test('queued journey denies a new script on the ' + page + ' page', async t => {
    const { result: r, net } = await explore(t, 6, { ...guided, change: site => {
      pages(site);
      site.scripts['/new.js'] = file('document.querySelector("h1").remove()');
      const tag = '<script src="/new.js"></script>';
      if (page === 'middle') site.article += tag;
      else site.scripts[destination].body += tag;
    } });
    assert.equal(r.status, 'interrupted');
    assert.equal(r.approve, undefined);
    assert.equal(r.boundary, 'scriptError');
    assert.equal(r.confirmed.length, page === 'middle' ? 0 : 1);
    assert(!net.requests.includes('/new.js'));
    assert(!r.handoffs.includes(key('/new.js')));
    assert.equal(r.firstVisit.children, 6);
    assert.equal(r.firstVisit.documents, page === 'middle' ? 2 : 3);
  });
}
