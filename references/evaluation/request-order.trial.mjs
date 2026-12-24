// #233, #235 and #237. Synthetic transport and disposable builds only. Neither the regular
// author nor an existing ZIP can opt into the experiment.
import assert from 'node:assert/strict';
import { appendFileSync, cpSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import test from 'node:test';
import { chromium } from '../ilts-04/node_modules/@playwright/test/index.mjs';
import { simulateDocuments, start, transport } from '../playwright/document-transport.mjs';
import { extract, replayExtraction, replayResult, temporary } from '../playwright/zip.mjs';
import { notificationWindow } from './request-order.mjs';
import { nativeResponses } from './native-responses.mjs';
import { receiptWindow } from './receipt-timing.mjs';

const home = '<header><nav><a hidden href="/article">Exhibits</a></nav></header>' +
  '<script type="module" src="/parent.js"></script>';
const article = '<h1>Exhibits</h1>';
const refusals = 'try{eval("1")}catch{}'.repeat(2);
const caller = refusals + '\nawait import("./child.js")';
const reveal = 'if(localStorage.length||sessionStorage.length||document.cookie)throw Error();' +
  'localStorage.seen="yes";sessionStorage.seen="yes";document.cookie="seen=yes";' +
  'document.querySelector("a").hidden=false';
const script = body => ({ body, headers: { 'content-type': 'text/javascript', 'content-disposition': 'inline' },
  fields: { 'content-type': ['text/javascript'], 'content-disposition': ['inline'] } });
const files = { '/parent.js': script(caller), '/child.js': script(reveal) };

// Separate diagnostic. The original stop has already aborted the guest.
// Listen only during normal shutdown, without a timer or a path to resume.
function observeShutdown(session, network, counts) {
  if (network.size !== 1) return;
  const [{ event, sent }] = network.values();
  if (!sent || event.resourceType !== 'Script') return;
  const start = performance.now();
  counts.receiptCutoff = counts.idResponses;
  counts.receiptTiming = 'unseen';
  session.once('Network.responseReceived', report => {
    const { response } = report;
    const same = report.requestId === event.networkId && report.frameId === event.frameId &&
      report.type === 'Script' && response.url === event.request.url && response.status === 200;
    counts.receiptTiming = same ? 'after-stop' : 'other';
    counts.receiptUs = Math.round((performance.now() - start) * 1000);
  });
  process.emit('trial-receipt-cutoff');
}

// Work only on copies before review. Fail on an unexpected integration point.
// The normal generator, approval, extraction and replay integrity checks then
// bind the experimental code to each fresh grant.
async function build(t, variant) {
  const timing = ['measure', 'synchronize'].includes(variant);
  const shutdown = variant === 'shutdown';
  assert(timing || shutdown || ['immediate', 'bounded', 'native'].includes(variant));
  const bounded = variant === 'bounded';
  const dir = temporary(t);
  for (const path of ['LICENSE', 'web', 'skills', 'references/evaluation/briefs.json']) {
    cpSync(new URL('../../' + path, import.meta.url), join(dir, path), { recursive: true });
  }
  symlinkSync(fileURLToPath(new URL('../ilts-04/', import.meta.url)), join(dir, 'references/ilts-04'), 'junction');
  writeFileSync(join(dir, 'package.json'), '{"private":true,"type":"module"}');
  function edit(relative, marker, lines, replacement = marker) {
    const path = join(dir, relative);
    const source = readFileSync(path, 'utf8');
    assert.equal(source.split(marker).length, 2);
    writeFileSync(path, source.replace(marker, () => lines + '\n' + replacement));
  }
  const insert = (name, ...args) => edit('skills/a11yquest-playwright/scripts/' + name + '.mjs', ...args);
  // Only the direct-import session is instrumented. The independent replay
  // observer of blocked evaluation keeps its own original event stream.
  insert('script-initiator', '    delivering(url, body) {',
    '    attach() { process.emit("trial-session", session); },' +
    (bounded ? '\n    begin: notificationWindow(session, () => doc),' : ''));
  if (bounded) insert('script-initiator', 'export async function observeScriptRequests', notificationWindow.toString());
  if (variant === 'native' || timing || shutdown) {
    // Use the direct import observer's own session and document, including
    // in an extracted ZIP. No extra navigation, origin or browser grant.
    insert('script-initiator', '    delivering(url, body) {',
      '    native: { session, current: () => doc },');
    insert('interactive', 'export async function protectInteractive', nativeResponses.toString());
    if (shutdown) insert('interactive', 'export async function protectInteractive', observeShutdown.toString());
    if (timing) {
      insert('interactive', 'export async function protectInteractive', receiptWindow.toString());
      insert('interactive', '    confirm() {', '    confirm(setup = false) {', '');
      // Only the first setup call can suspend. Keep the synchronous seals
      // ahead of it and repeat the guard before clearing the observation.
      edit('web/discovery.mjs', '    guard.confirm();\n    if (!response?.ok()',
        '    await guard.confirm(true);', '    if (!response?.ok()');
      edit('skills/a11yquest-playwright/assets/journey.spec.mjs.in',
        '/* public */      guard.confirm();', '/* public */      await guard.confirm(!current);', '');
    }
    insert('interactive', "  await context.route('**/*', async route => {",
      "  const ids = await nativeResponses(initiators.native, counts, stopped, () => outside('unverified')" +
      (timing ? ", receiptWindow(initiators.native, page, stopped, counts, '" + variant +
        "', () => process.emit('trial-receipt-cutoff'))" : shutdown ? ", undefined, observeShutdown" : "") + ");");
    insert('interactive', '      response ??= await read(target, kind, false, resourceProgress);',
      '      const deliver = await ids.hold(route);\n      stopped.throwIfAborted();');
    insert('interactive', '      await route.fulfill({ status: 200, ...response });',
      '      await deliver({ status: 200, ...response });', '');
    insert('interactive', '/* dependency */      initiators?.clear();', timing ?
      '      const wait = ids.confirm(setup);\n      if (wait) return wait.then(() => this.confirm());' :
      '      ids.confirm();');
  }
  insert('interactive', '/* dependency */  styles.directImport =', [
    '  initiators?.attach();',
    '  page.on("response", response => {',
    '    if (response.request().resourceType() === "script") counts.scriptResponses = (counts.scriptResponses ?? 0) + 1;',
    '  });',
    '  styles.report = (doc, input) => {',
    bounded ? '    const pending = initiators?.begin(doc, input, page, stopped);' : '    const pending = undefined;',
    '    process.emit("trial-check");',
    '    if (!pending) return;',
    '    return pending.then(result => {',
    '      counts.notification = result;',
    '      requireScope(result === "reported" && !stopped.aborted, "scriptSource", "script");',
    '    });',
    '  };',
  ].join('\n'));
  insert('static-styles', '/* dependency */        const proof = this.directImport', [
    '        const pending = this.report(doc, input);',
    '        if (pending) {',
    '          await pending;',
    '          signal.throwIfAborted();',
    '          requireScope(doc === current && !doc.sealed && !doc.imported, "scriptSource", "script");',
    '        }',
  ].join('\n'));
  const { workspace } = await import(pathToFileURL(join(dir, 'web/workspace.mjs')));
  return run => {
    const app = workspace(temporary(run), { allowDiscovery: true, prepared: [] });
    run.after(app.close);
    return app;
  };
}

// Test transport can hold or omit a genuine notification. It cannot invent
// a caller, send a browser request or supply permission. The hooks live only
// in the host process and in the temporary Playwright worker configuration.
function schedule(mode, client) {
  if (mode === 'natural') return () => {};
  let release, checked = false;
  function check() {
    checked = true;
    if (mode !== 'omit' && release) queueMicrotask(release);
  }
  function cutoff() {
    client?.abort();
    if (release && mode === 'receipt-shutdown') queueMicrotask(release);
    else if (release) setImmediate(release);
  }
  function attach(session) {
    if (mode === 'native-disabled') {
      const send = session.send.bind(session);
      session.send = (method, ...args) => method === 'Fetch.enable' ? Promise.resolve({}) : send(method, ...args);
    }
    const emit = session.emit.bind(session);
    let parent;
    session.emit = (name, event, ...rest) => {
      if (mode.startsWith('receipt-')) {
        if (name === 'Network.responseReceived' && event.response.url.endsWith('/child.js')) {
          if (mode === 'receipt-missing') return true;
          release = () => {
            if (mode === 'receipt-invalid') event = { ...event, response: { ...event.response, status: 403 } };
            emit(name, event, ...rest);
            if (mode === 'receipt-repeat') emit(name, event, ...rest);
          };
          return true;
        }
        return emit(name, event, ...rest);
      }
      // Withhold only the independent observer's post-delivery receipt.
      // The actual request, pause, response and Playwright event are unchanged.
      if (mode === 'native-receipt' && name === 'Network.responseReceived' &&
          event.response.url.endsWith('/child.js')) return true;
      if (mode === 'late' && name === 'Fetch.requestPaused' && event.request.url.endsWith('/child.js')) {
        const sent = emit(name, event, ...rest);
        if (!release) throw Error('No delayed report to release');
        release();
        return sent;
      }
      if (mode.startsWith('native-') && name === 'Fetch.requestPaused') {
        if (event.request.url.endsWith('/parent.js')) parent = event;
        if (event.request.url.endsWith('/child.js')) {
          if (mode === 'native-absent') return true;
          if (mode === 'native-repeat') emit(name, event, ...rest);
          if (mode === 'native-missing') event = { ...event, networkId: undefined };
          if (mode === 'native-wrong') event = { ...event, networkId: 'unknown' };
          if (mode === 'native-reused') event = { ...event, networkId: parent.networkId };
          if (mode === 'native-marker') event = { ...event, responseHeaders: parent.responseHeaders };
        }
      }
      if (mode.startsWith('native-')) return emit(name, event, ...rest);
      if (name !== 'Network.requestWillBeSent' || event.request.url !== 'https://field-station.example.org/child.js')
        return emit(name, event, ...rest);
      if (release) throw new Error('Unexpected second child request');
      release = () => {
        emit(name, event, ...rest);
        if (mode === 'duplicate') emit(name, event, ...rest);
      };
      if (checked && mode !== 'omit') release();
      return true;
    };
  }
  process.once('trial-session', attach);
  process.once('trial-check', check);
  if (mode.startsWith('receipt-')) process.once('trial-receipt-cutoff', cutoff);
  return () => {
    process.off('trial-session', attach);
    process.off('trial-check', check);
    process.off('trial-receipt-cutoff', cutoff);
  };
}

function summary(result) {
  return { outcome: result.status ?? result.unassisted.outcome, notification: result.notification,
    pauses: result.idPauses, received: result.idResponses, stop: result.idStop,
    cutoff: result.receiptCutoff, receipt: result.receiptTiming, us: result.receiptUs,
    boundary: result.boundary, script: result.scriptRule, reads: result.requests,
    imports: result.directImports, refusals: result.blockedEvaluation, delivered: result.scriptResponses,
    ms: result.browserMs ?? result.elapsedMs };
}

async function explore(app, net, mode, scripts = files) {
  Object.assign(net, { body: home, article, scripts });
  const preview = await app('explorepreview', { url: start, brief: 'Go to Exhibits using the header navigation' });
  const client = mode === 'receipt-disconnect' ? new AbortController() : undefined;
  const detach = schedule(mode, client);
  try {
    const result = await app('exploreallow', { token: preview.token }, client?.signal);
    await assert.rejects(app('exploreallow', { token: preview.token }));
    return result;
  } finally { detach(); }
}

async function replay(t, app, saved, mode, scripts = files, destination = article, viewport) {
  const { cwd } = await extract(t, app, await app('export', saved));
  simulateDocuments(cwd, home, destination, false, {}, scripts, viewport);
  appendFileSync(join(cwd, 'playwright.config.mjs'), '\n(' + schedule.toString() + ')(' + JSON.stringify(mode) + ');\n');
  try {
    return await replayExtraction(cwd);
  } catch (error) {
    if (error.code !== 1 || !/^indeterminate /.test(error.stdout)) throw error;
    return replayResult(cwd);
  }
}

function completed(result) {
  if (result.unassisted) assert.equal(result.unassisted.outcome, 'completed');
  else assert.equal(result.status, 'complete');
  assert.equal(result.directImports, 1);
  assert.equal(result.inlineScripts, 2);
  assert.equal(result.blockedEvaluation, 2);
  assert.equal(result.blockedRequests, 0);
  assert.equal(result.requests, 4);
  assert.equal(result.scriptResponses, 2);
  assert.equal((result.confirmed ?? result.unassisted.confirmed).length, 1);
}

function stoppedAtSetup(run) {
  assert.equal(run.unassisted.outcome, 'indeterminate');
  assert.deepEqual(run.unassisted.confirmed, []);
  assert.equal(run.startingState, 'unverified');
  assert.equal(run.commandCount, 1);
  assert.equal(run.blockedRequests, 1);
  assert.equal(run.requests, 3);
  assert.equal(run.scriptResponses, 1);
}

test('one real request notification can arrive after the independent source check begins', { timeout: 120000 }, async t => {
  const net = transport(t.mock);
  const current = (await build(t, 'immediate'))(t);
  const baseline = await explore(current, net, 'after');
  t.diagnostic('Immediate ' + JSON.stringify(summary(baseline)));
  assert.equal(baseline.boundary, 'scriptSource');
  assert.equal(baseline.scriptResponses, 1);
  assert.equal(baseline.approve, undefined);
  assert.deepEqual(net.requests.splice(0), ['/', '/parent.js', '/child.js']);
  const app = (await build(t, 'bounded'))(t);
  const result = await explore(app, net, 'after');
  t.diagnostic('Synchronized ' + JSON.stringify(summary(result)));
  assert.equal(result.notification, 'reported');
  completed(result);
  assert.deepEqual(net.requests.splice(0), ['/', '/parent.js', '/child.js', '/article']);
  const saved = await app('approve', { token: result.approve });
  const fresh = await replay(t, app, saved, 'after');
  t.diagnostic('Independent ZIP ' + JSON.stringify(summary(fresh)));
  assert.equal(fresh.notification, 'reported');
  completed(fresh);
  const missing = await replay(t, app, saved, 'omit');
  t.diagnostic('Omitted ' + JSON.stringify(summary(missing)));
  stoppedAtSetup(missing);
  assert.equal(missing.directImports, undefined);
  assert(missing.notification === 'expired' && missing.boundary === 'scriptSource' ||
    missing.boundary === 'scriptChanged' && missing.scriptRule === 'pending');
  const duplicate = await replay(t, app, saved, 'duplicate');
  t.diagnostic('Duplicate ' + JSON.stringify(summary(duplicate)));
  stoppedAtSetup(duplicate);
  assert.equal(duplicate.notification, 'conflict');
  assert.equal(duplicate.boundary, 'scriptSource');
  assert.equal(duplicate.directImports, undefined);
  const pending = await replay(t, app, saved, 'natural',
    { ...files, '/child.js': { ...files['/child.js'], pending: true } });
  t.diagnostic('Outstanding ' + JSON.stringify(summary(pending)));
  stoppedAtSetup(pending);
  assert.equal(pending.scriptRule, 'pending');
  assert.equal(pending.notification, undefined);
  const changed = await replay(t, app, saved, 'after', { ...files, '/child.js': script(reveal + ' ') });
  t.diagnostic('Changed child ' + JSON.stringify(summary(changed)));
  stoppedAtSetup(changed);
  assert.equal(changed.notification, 'reported');
  assert.equal(changed.scriptRule, 'response');
  const wrong = await replay(t, app, saved, 'after', files, '<h1>Elsewhere</h1>');
  t.diagnostic('Wrong heading ' + JSON.stringify(summary(wrong)));
  assert.equal(wrong.unassisted.reason, 'outcome');
  assert.deepEqual(wrong.unassisted.confirmed, []);
  assert.equal(wrong.startingState, 'verified');
  assert.equal(wrong.directImports, 1);
  assert.equal(wrong.blockedEvaluation, 2);
  assert.equal(wrong.requests, 4);
  assert.equal(wrong.scriptResponses, 2);
  assert.equal(wrong.blockedRequests, 0);
});

for (const variant of ['bounded', 'native']) test(variant + ' refuses a computed import with identical bytes', async t => {
  const net = transport(t.mock);
  const app = (await build(t, variant))(t);
  const mode = variant === 'bounded' ? 'after' : 'natural';
  const alternate = { ...files, '/parent.js': script(refusals +
    '\nconst path="./child.js"; if(innerWidth<600) await import(path); else await import("./child.js")') };
  const result = await explore(app, net, mode, alternate);
  completed(result);
  const saved = await app('approve', { token: result.approve });
  const narrow = await replay(t, app, saved, mode, alternate, article, { width: 420, height: 640 });
  t.diagnostic('Computed ' + JSON.stringify(summary(narrow)));
  stoppedAtSetup(narrow);
  if (variant === 'bounded') assert.equal(narrow.notification, 'reported');
  else {
    assert.equal(narrow.idPauses, 3);
    assert.equal(narrow.idResponses, 2);
  }
  assert.equal(narrow.boundary, 'scriptSource');
  assert.equal(narrow.directImports, undefined);
  const wide = await replay(t, app, saved, mode, alternate);
  if (variant === 'bounded') completed(wide);
  else linked(wide);
});

// A separate offline comparison. Only the fixed document can be delivered.
// An Origin header distinguishes the two modes for scoring only. It never
// identifies a request in the guard or supplies permission.
test('native response pauses distinguish simultaneous reads but cannot count elements', async t => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  for (const [stage, different] of [['Request', false], ['Response', false], ['Response', true]]) {
    const context = await browser.newContext({ offline: true, serviceWorkers: 'block', acceptDownloads: false });
    const page = await context.newPage();
    const session = await context.newCDPSession(page);
    const network = new Map(), routes = new Map(), pauses = [], delivered = [];
    const origin = headers => Object.keys(headers).some(name => name.toLowerCase() === 'origin');
    page.on('response', r => delivered.push(r.request().resourceType()));
    await session.send('Network.enable');
    session.on('Network.requestWillBeSent', event => {
      if (event.type === 'Script') network.set(event.requestId, event.request);
    });
    session.on('Fetch.requestPaused', async event => {
      pauses.push(event);
      await session.send('Fetch.failRequest', { requestId: event.requestId, errorReason: 'BlockedByClient' });
    });
    await session.send('Fetch.enable', { patterns: [{ resourceType: 'Script', requestStage: stage }] });
    const scripts = '<script async src="/same.js"></script>' +
      '<script async ' + (different ? 'crossorigin="anonymous"' : '') + ' src="/same.js"></script>';
    const pending = [];
    let intercepted = 0;
    await context.route('**/*', async route => {
      const request = route.request();
      if (request.resourceType() === 'document') {
        return route.fulfill({ status: 200, contentType: 'text/html', body: scripts });
      }
      intercepted++;
      if (stage === 'Request') return route.abort('blockedbyclient');
      const token = globalThis.crypto.randomUUID();
      routes.set(token, request);
      pending.push(() => route.fulfill({ status: 403, headers: { 'x-trial-response': token }, body: '' }));
      if (different && pending.length === 1) return;
      // Deliberately present the second response first.
      for (const deny of pending.reverse()) await deny();
    });
    await page.goto('https://ids.invalid/', { timeout: 5000 });
    assert.deepEqual(delivered, ['document']);
    assert.equal(await page.locator('script').count(), 2);
    const expected = different ? 2 : 1;
    assert.equal(network.size, expected);
    assert.equal(pauses.length, expected);
    assert.equal(new Set(pauses.map(p => p.requestId)).size, expected);
    assert.equal(new Set(pauses.map(p => p.networkId)).size, expected);
    assert.equal(routes.size, stage === 'Request' ? 0 : expected);
    assert.equal(intercepted, routes.size);
    const order = [];
    for (const pause of pauses) {
      const report = network.get(pause.networkId);
      assert.ok(report);
      if (stage === 'Request') continue;
      const token = pause.responseHeaders.find(h => h.name.toLowerCase() === 'x-trial-response').value;
      const request = routes.get(token);
      assert.equal(pause.responseStatusCode, 403);
      assert.equal(report.url, request.url());
      assert.equal(origin(report.headers), origin(request.headers()));
      order.push(token);
    }
    assert.deepEqual(order, [...routes.keys()].reverse());
    if (different) assert.equal(new Set([...routes.values()].map(r => origin(r.headers()))).size, 2);
    t.diagnostic(JSON.stringify({ stage, different, requests: network.size, routes: routes.size, pauses: pauses.length }));
    await context.close();
  }
});

function linked(result) {
  completed(result);
  assert.equal(result.idPauses, 4);
  assert.equal(result.idResponses, 4);
  assert.equal(result.idStop, undefined);
}

test('native response IDs in a fresh guest and independent ZIP', { timeout: 120000 }, async t => {
  const net = transport(t.mock);
  const app = (await build(t, 'native'))(t);
  const visit = await explore(app, net, 'natural');
  t.diagnostic('Visit ' + JSON.stringify(summary(visit)));
  linked(visit);
  assert.deepEqual(net.requests, ['/', '/parent.js', '/child.js', '/article']);
  const saved = await app('approve', { token: visit.approve });
  const run = await replay(t, app, saved, 'natural');
  t.diagnostic('Replay ' + JSON.stringify(summary(run)));
  linked(run);
  for (const [fault, reason] of [
    ['native-missing', 'identity'], ['native-wrong', 'observer'], ['native-reused', 'identity'],
    ['native-marker', 'route'], ['native-repeat', 'route'], ['native-absent', 'timeout'],
    ['omit', 'observer'], ['late', 'observer'],
  ]) {
    const blocked = await replay(t, app, saved, fault);
    t.diagnostic(fault + ' ' + JSON.stringify(summary(blocked)));
    assert.equal(blocked.unassisted.outcome, 'indeterminate');
    assert.deepEqual(blocked.unassisted.confirmed, []);
    assert.equal(blocked.startingState, 'unverified');
    assert.equal(blocked.commandCount, 1);
    // The original confirmation can overtake a missing pause. It must
    // still win then, with no extension to reach the experiment's timer.
    if (fault === 'native-absent' && blocked.idStop === undefined) {
      assert.equal(blocked.boundary, 'scriptChanged');
      assert.equal(blocked.scriptRule, 'pending');
    } else {
      assert.equal(blocked.boundary, 'unverified');
      assert.equal(blocked.idStop, reason);
    }
    assert.equal(blocked.requests, 2);
    assert.equal(blocked.idResponses, 2);
    assert.equal(blocked.scriptResponses, 1);
    assert.equal(blocked.blockedRequests, 1);
  }
  for (const [name, child, expected] of [
    ['changed', script(reveal + ' '), 'response'],
    ['pending', { ...files['/child.js'], pending: true }, 'pending'],
  ]) {
    const blocked = await replay(t, app, saved, 'natural', { ...files, '/child.js': child });
    t.diagnostic(name + ' ' + JSON.stringify(summary(blocked)));
    stoppedAtSetup(blocked);
    assert.equal(blocked.scriptRule, expected);
    assert.equal(blocked.idPauses, 3);
    assert.equal(blocked.idResponses, 2);
  }
  const wrong = await replay(t, app, saved, 'natural', files, '<h1>Elsewhere</h1>');
  t.diagnostic('Arrival ' + JSON.stringify(summary(wrong)));
  assert.equal(wrong.unassisted.reason, 'outcome');
  assert.deepEqual(wrong.unassisted.confirmed, []);
  assert.equal(wrong.idResponses, 4);
  assert.equal(wrong.blockedEvaluation, 2);
  assert.equal(wrong.blockedRequests, 0);
  const refused = await explore(app, net, 'native-missing');
  assert.equal(refused.status, 'interrupted');
  assert.equal(refused.idStop, 'identity');
  assert.equal(refused.approve, undefined);
  assert.equal(refused.requests, 2);
  assert.equal(refused.scriptResponses, 1);
  for (const phase of ['visit', 'ZIP']) {
    const missing = phase === 'visit' ? await explore(app, net, 'native-receipt') :
      await replay(t, app, saved, 'native-receipt');
    t.diagnostic('No child receipt ' + phase + ' ' + JSON.stringify(summary(missing)));
    if (phase === 'visit') {
      assert.equal(missing.status, 'interrupted');
      assert.equal(missing.approve, undefined);
    } else {
      assert.equal(missing.unassisted.outcome, 'indeterminate');
      assert.deepEqual(missing.unassisted.confirmed, []);
      assert.equal(missing.startingState, 'unverified');
    }
    assert.equal(missing.idStop, 'incomplete');
    assert.equal(missing.boundary, 'unverified');
    assert.equal(missing.requests, 3);
    assert.equal(missing.idPauses, 3);
    assert.equal(missing.idResponses, 2);
    assert.equal(missing.scriptResponses, 2);
    assert.equal(missing.directImports, 1);
    assert.equal(missing.blockedEvaluation, 2);
  }
  const disabled = await replay(t, app, saved, 'native-disabled');
  t.diagnostic('No interceptor ' + JSON.stringify(summary(disabled)));
  assert.equal(disabled.unassisted.outcome, 'indeterminate');
  assert.deepEqual(disabled.unassisted.confirmed, []);
  assert.equal(disabled.startingState, 'unverified');
  assert.equal(disabled.requests, 1);
  assert.equal(disabled.idPauses, undefined);
  assert.equal(disabled.idResponses, undefined);
  assert.equal(disabled.scriptResponses, undefined);
});

function cutoffStop(result, timing, reason = 'incomplete') {
  if (result.unassisted) {
    assert.equal(result.unassisted.outcome, 'indeterminate');
    assert.deepEqual(result.unassisted.confirmed, []);
    assert.equal(result.startingState, 'unverified');
    assert.equal(result.commandCount, 1);
  } else {
    assert.equal(result.status, 'interrupted');
    assert.equal(result.approve, undefined);
  }
  assert.equal(result.boundary, 'unverified');
  assert.equal(result.idStop, reason);
  assert.equal(result.receiptCutoff, 2);
  assert.equal(result.receiptTiming, timing);
  assert.equal(result.idResponses, ['late', 'conflict'].includes(timing) ? 3 : 2);
  assert.equal(result.requests, 3);
  assert.equal(result.scriptResponses, 2);
  assert.equal(result.blockedEvaluation, 2);
  assert.equal(result.directImports, 1);
  assert.equal(result.blockedRequests, 1);
}

test('receipt timing preserves the first cutoff and requires new evidence in each ZIP', { timeout: 120000 }, async t => {
  const net = transport(t.mock);
  for (const variant of ['measure', 'synchronize']) {
    const app = (await build(t, variant))(t);
    const visit = await explore(app, net, 'receipt-late');
    t.diagnostic(variant + ' visit ' + JSON.stringify(summary(visit)));
    if (variant === 'measure') cutoffStop(visit, 'late');
    else linked(visit);
    assert.equal(visit.receiptTiming, 'late');
    // A stopped exploration cannot supply a grant for the ZIP comparison.
    const source = variant === 'measure' ? await explore(app, net, 'natural') : visit;
    linked(source);
    const saved = await app('approve', { token: source.approve });
    const run = await replay(t, app, saved, 'receipt-late');
    t.diagnostic(variant + ' replay ' + JSON.stringify(summary(run)));
    if (variant === 'measure') cutoffStop(run, 'late');
    else linked(run);
    assert.equal(run.receiptTiming, 'late');
    for (const result of [visit, run]) {
      assert.equal(result.receiptCutoff, 2);
      assert(result.receiptUs >= 0 && result.receiptUs <= 10000);
    }
    const omitted = await replay(t, app, saved, 'receipt-missing');
    t.diagnostic(variant + ' missing ' + JSON.stringify(summary(omitted)));
    cutoffStop(omitted, 'unobserved');
    assert.equal(omitted.receiptUs, undefined);
    if (variant === 'measure') continue;
    const missing = await explore(app, net, 'receipt-missing');
    cutoffStop(missing, 'unobserved');
    const cancelled = await explore(app, net, 'receipt-disconnect');
    t.diagnostic('Disconnected ' + JSON.stringify(summary(cancelled)));
    assert.equal(cancelled.reason, 'cancelled');
    assert.equal(cancelled.receiptTiming, 'cancelled');
    assert.equal(cancelled.requests, 3);
    assert.deepEqual(cancelled.confirmed, []);
    assert.equal(cancelled.approve, undefined);
    const repeated = await replay(t, app, saved, 'receipt-repeat');
    t.diagnostic('Repeated ' + JSON.stringify(summary(repeated)));
    cutoffStop(repeated, 'conflict');
    const invalid = await replay(t, app, saved, 'receipt-invalid');
    t.diagnostic('Invalid ' + JSON.stringify(summary(invalid)));
    cutoffStop(invalid, 'cancelled', 'response');
    for (const [child, reason] of [
      [script(reveal + ' '), 'response'],
      [{ ...files['/child.js'], pending: true }, 'pending'],
    ]) {
      const refused = await replay(t, app, saved, 'natural', { ...files, '/child.js': child });
      stoppedAtSetup(refused);
      assert.equal(refused.scriptRule, reason);
      assert.equal(refused.receiptCutoff, undefined);
    }
    const wrong = await replay(t, app, saved, 'receipt-late', files, '<h1>Elsewhere</h1>');
    assert.equal(wrong.receiptTiming, 'late');
    assert.equal(wrong.unassisted.reason, 'outcome');
    assert.deepEqual(wrong.unassisted.confirmed, []);
    assert.equal(wrong.idResponses, 4);
    assert.equal(wrong.blockedRequests, 0);
  }
});

test('receipt timing during shutdown records a report without overriding the stop', async t => {
  const net = transport(t.mock);
  const app = (await build(t, 'shutdown'))(t);
  const late = await explore(app, net, 'receipt-shutdown');
  t.diagnostic('After stop ' + JSON.stringify(summary(late)));
  cutoffStop(late, 'after-stop');
  const absent = await explore(app, net, 'receipt-missing');
  cutoffStop(absent, 'unseen');
});

const series = process.env.A11YQUEST_ORDER_SERIES;
// Sample the original exploration cutoff more often, without granting
// approval or replay. The diagnostic build cannot resume a stopped visit.
if (['observe', 'shutdown'].includes(series)) test('observation only', async t => {
  const net = transport(t.mock);
  const variant = series === 'shutdown' ? 'shutdown' : 'measure';
  const open = await build(t, variant);
  for (let i = 1; i <= 100; i++) await t.test('visit ' + i, async run => {
    const visit = await explore(open(run), net, 'natural');
    run.diagnostic(variant + ' visit ' + JSON.stringify(summary(visit)));
    if (visit.status === 'complete') linked(visit);
    else if (variant === 'shutdown') {
      assert(['after-stop', 'unseen'].includes(visit.receiptTiming));
      cutoffStop(visit, visit.receiptTiming);
    } else cutoffStop(visit, 'late');
  });
});

// Each worker alternates the order of both builds. Keep #233's classified
// stops in the measurements. #237 measures the first cutoff in both builds.
// Only the diagnostic build is expected to stop on a verified late receipt.
if (['1', 'native', 'receipts'].includes(series)) test('ordinary timing', async t => {
  const net = transport(t.mock);
  const names = series === 'receipts' ? ['measure', 'synchronize'] :
    ['immediate', series === 'native' ? 'native' : 'bounded'];
  const pair = [];
  for (const name of names) pair.push([name, await build(t, name)]);
  for (let round = 1; round <= 40; round++) {
    for (const [name, open] of pair) await t.test(name + ' ' + round, async run => {
      const app = open(run);
      const visit = await explore(app, net, 'natural');
      run.diagnostic(name + ' visit ' + JSON.stringify(summary(visit)));
      if (name === 'measure' && visit.status !== 'complete') return cutoffStop(visit, 'late');
      const verify = ['immediate', 'bounded'].includes(name) ? completed : linked;
      if (verify === completed && visit.status !== 'complete') {
        assert.equal(visit.approve, undefined);
        assert.equal(visit.boundary, 'scriptSource');
        return;
      }
      verify(visit);
      const saved = await app('approve', { token: visit.approve });
      const result = await replay(run, app, saved, 'natural');
      run.diagnostic(name + ' replay ' + JSON.stringify(summary(result)));
      if (name === 'measure' && result.unassisted.outcome !== 'completed') return cutoffStop(result, 'late');
      if (verify === linked || result.unassisted.outcome === 'completed') return verify(result);
      stoppedAtSetup(result);
      assert(result.boundary === 'scriptSource' || result.scriptRule === 'pending');
    });
    pair.reverse();
  }
});
