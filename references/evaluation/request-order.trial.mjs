// #233. Synthetic transport and disposable builds only. Neither the regular
// author nor an existing ZIP can opt into the experiment.
import assert from 'node:assert/strict';
import { appendFileSync, cpSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import test from 'node:test';
import { simulateDocuments, start, transport } from '../playwright/document-transport.mjs';
import { extract, replayExtraction, replayResult, temporary } from '../playwright/zip.mjs';
import { notificationWindow } from './request-order.mjs';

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

// Work only on copies before review. Fail on an unexpected integration point.
// The normal generator, approval, extraction and replay integrity checks then
// bind the experimental code, including the waiting rule, to each fresh grant.
async function build(t, bounded) {
  const dir = temporary(t);
  for (const path of ['LICENSE', 'web', 'skills', 'references/evaluation/briefs.json']) {
    cpSync(new URL('../../' + path, import.meta.url), join(dir, path), { recursive: true });
  }
  symlinkSync(fileURLToPath(new URL('../ilts-04/', import.meta.url)), join(dir, 'references/ilts-04'), 'junction');
  writeFileSync(join(dir, 'package.json'), '{"private":true,"type":"module"}');
  function insert(name, marker, lines) {
    const path = join(dir, 'skills/a11yquest-playwright/scripts', name + '.mjs');
    const source = readFileSync(path, 'utf8');
    assert.equal(source.split(marker).length, 2);
    writeFileSync(path, source.replace(marker, () => lines + '\n' + marker));
  }
  // Only the direct-import session is instrumented. The independent replay
  // observer of blocked evaluation keeps its own original event stream.
  insert('script-initiator', '    delivering(url, body) {',
    '    attach() { process.emit("trial-session", session); },' +
    (bounded ? '\n    begin: notificationWindow(session, () => doc),' : ''));
  if (bounded) insert('script-initiator', 'export async function observeScriptRequests', notificationWindow.toString());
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
function schedule(mode) {
  if (mode === 'natural') return () => {};
  let release, checked = false;
  function check() {
    checked = true;
    if (mode !== 'omit' && release) queueMicrotask(release);
  }
  function attach(session) {
    const emit = session.emit.bind(session);
    session.emit = (name, event, ...rest) => {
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
  return () => {
    process.off('trial-session', attach);
    process.off('trial-check', check);
  };
}

function summary(result) {
  return { outcome: result.status ?? result.unassisted.outcome, notification: result.notification,
    boundary: result.boundary, script: result.scriptRule, reads: result.requests,
    imports: result.directImports, refusals: result.blockedEvaluation, delivered: result.scriptResponses,
    ms: result.browserMs ?? result.elapsedMs };
}

async function explore(app, net, mode, scripts = files) {
  Object.assign(net, { body: home, article, scripts });
  const preview = await app('explorepreview', { url: start, brief: 'Go to Exhibits using the header navigation' });
  const detach = schedule(mode);
  try {
    const result = await app('exploreallow', { token: preview.token });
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
  const current = (await build(t, false))(t);
  const baseline = await explore(current, net, 'after');
  t.diagnostic('Immediate ' + JSON.stringify(summary(baseline)));
  assert.equal(baseline.boundary, 'scriptSource');
  assert.equal(baseline.scriptResponses, 1);
  assert.equal(baseline.approve, undefined);
  assert.deepEqual(net.requests.splice(0), ['/', '/parent.js', '/child.js']);
  const app = (await build(t, true))(t);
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

test('an authentic late report cannot substitute a computed import with identical bytes', async t => {
  const net = transport(t.mock);
  const app = (await build(t, true))(t);
  const alternate = { ...files, '/parent.js': script(refusals +
    '\nconst path="./child.js"; if(innerWidth<600) await import(path); else await import("./child.js")') };
  const result = await explore(app, net, 'after', alternate);
  completed(result);
  const saved = await app('approve', { token: result.approve });
  const narrow = await replay(t, app, saved, 'after', alternate, article, { width: 420, height: 640 });
  t.diagnostic('Computed ' + JSON.stringify(summary(narrow)));
  stoppedAtSetup(narrow);
  assert.equal(narrow.notification, 'reported');
  assert.equal(narrow.boundary, 'scriptSource');
  assert.equal(narrow.directImports, undefined);
  const wide = await replay(t, app, saved, 'after', alternate);
  completed(wide);
});

// Each worker alternates the order of both builds. A policy interruption
// remains a measured loss. Unexpected outcomes still fail the comparison.
if (process.env.A11YQUEST_ORDER_SERIES === '1') test('ordinary timing', async t => {
  const net = transport(t.mock);
  const immediate = await build(t, false);
  const bounded = await build(t, true);
  const pair = [['immediate', immediate], ['bounded', bounded]];
  for (let round = 1; round <= 40; round++) {
    for (const [name, open] of pair) await t.test(name + ' ' + round, async run => {
      const app = open(run);
      const visit = await explore(app, net, 'natural');
      run.diagnostic(name + ' visit ' + JSON.stringify(summary(visit)));
      if (visit.status !== 'complete') {
        assert.equal(visit.approve, undefined);
        assert.equal(visit.boundary, 'scriptSource');
        return;
      }
      completed(visit);
      const saved = await app('approve', { token: visit.approve });
      const result = await replay(run, app, saved, 'natural');
      run.diagnostic(name + ' replay ' + JSON.stringify(summary(result)));
      if (result.unassisted.outcome === 'completed') return completed(result);
      stoppedAtSetup(result);
      assert(result.boundary === 'scriptSource' || result.scriptRule === 'pending');
    });
    pair.reverse();
  }
});
