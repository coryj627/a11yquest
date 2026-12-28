import assert from 'node:assert/strict';
import { appendFileSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { extract, replayExtraction, replayResult } from '../playwright/zip.mjs';
import { simulateDocuments } from '../playwright/document-transport.mjs';
import { child, denseRegistration, file, positionFixture, registration, startup, workerSizes } from './module-fixture.mjs';

export const declared = [...startup, '/later.js'];

export function overlapSite(large = false) {
  const site = positionFixture();
  site.body += '<script async src="/later.js"></script>';
  site.scripts['/later.js'] = file(registration('60,()=>{}').padEnd(65537));
  site.scripts['/start.js'] = file(registration('42,()=>{}'));
  site.scripts['/runtime.js'].body = site.scripts['/runtime.js'].body.replace('"load"', '"DOMContentLoaded"');
  if (large) {
    // Retain the paired positions and four unresolved calls without
    // requesting any of these additional targets in the test viewport.
    const caller = site.scripts['/caller.js'];
    caller.body = caller.body.replace('if(innerWidth>900)',
      'if(innerWidth<100){t.A(50+2);t.A(50+3);t.A(50+4);t.A(50+5)}if(innerWidth<110)')
      .replace('}else{', '}else if(innerWidth<120){');
  } else site.scripts['/caller.js'] = file(registration('41,t=>{if(innerWidth<100)t.A(58);else t.A(52)}'));
  return site;
}

// Match the earlier tag count and input sizes with generated modules only.
export function fullInventory(site, expected) {
  const sizes = [...workerSizes].sort((a, b) => a - b);
  site.scripts['/later.js'].body = denseRegistration(4000).padEnd(sizes.pop());
  let tags = '';
  for (let i = 0; i < 30; i++) {
    const name = '/part-' + i + '.js';
    expected.push(name);
    const body = registration((100 + i) + ',()=>{}');
    site.scripts[name] = file(body.padEnd(sizes[i] ?? body.length));
    tags += '<script src="' + name + '"></script>';
  }
  site.body = site.body.replace('<script src="/start.js">', tags + '<script src="/start.js">');
}

// The guest and its ledger are unchanged inside the extracted ZIP.
// Only the test site, response timing and disconnected launcher live outside.
export function configureReplay(cwd, site, launch, width, setup) {
  simulateDocuments(cwd, site.body, site.article, false, {}, site.scripts);
  const config = join(cwd, 'playwright.config.mjs');
  appendFileSync(config, [
    '', "const t = { mock, after: fn => process.once('exit', fn) };", ...setup,
  ].join('\n'));
  renameSync(config, join(cwd, 'fixture.mjs'));
  const use = { viewport: { width, height: 720 },
    launchOptions: { executablePath: launch.executablePath, chromiumSandbox: true } };
  writeFileSync(config, "import './fixture.mjs';\nexport default " + JSON.stringify({ use }));
}

export function overlapWorker(t, net, remainingPriorWorkers = 0, delay = 0, first = child, beforeHold = false) {
  const started = Promise.withResolvers(), held = Promise.withResolvers();
  // Order the fixture's last blocking script and the worker's completion.
  // The browser still produces the real request, denial and native hold.
  const ready = Promise.withResolvers();
  if (!remainingPriorWorkers) ready.resolve();
  net.schedule = (path, send) => {
    if (path === '/start.js') return started.promise.then(send);
    if (path === '/later.js') return ready.promise.then(send);
    send();
  };
  function overlap(worker) {
    if (remainingPriorWorkers > 0) {
      remainingPriorWorkers--;
      if (!remainingPriorWorkers) ready.resolve();
      return;
    }
    process.off('worker', overlap);
    const terminate = worker.terminate.bind(worker);
    t.mock.method(worker, 'terminate', async () => {
      const code = await terminate();
      await held.promise;
      if (delay) await process.getBuiltinModule('node:timers/promises').setTimeout(delay);
      return code;
    });
    started.resolve();
  }
  function attach(session) {
    session.on(beforeHold ? 'Network.requestWillBeSent' : 'Fetch.requestPaused', event => {
      if (event.request.url.endsWith(first)) held.resolve();
    });
    session.once('close', held.resolve);
  }
  process.on('worker', overlap);
  process.once('trial-assets', attach);
  t.after(() => process.off('worker', overlap));
  t.after(() => process.off('trial-assets', attach));
}

export function checkStartup({ sync, inventory }, settled = false, outstanding = settled ? 0 : 1) {
  assert.equal(sync.initial.inventory.handed, 35 - outstanding);
  assert.equal(sync.initial.stage, outstanding ? 'startup' : 'mapped');
  assert.equal(sync.initial.inventory.confirmed, 35 - outstanding);
  assert.equal(sync.admitted, 35);
  assert.equal(sync.outstanding, outstanding);
  assert.equal(sync.bound, true);
  assert.equal(sync.inventory.confirmed, 35);
  assert.equal(sync.inventory.accepted, 34);
  assert.equal(sync.inventory.candidates, 12);
  assert.equal(sync.inventory.calls, 16);
  assert.equal(sync.exact, 1);
  assert.equal(sync.outcome, 'verified');
  assert.ok(sync.us > 0 && sync.us <= 250000);
  assert.equal(inventory.parsed, 7);
  assert.equal(inventory.bytes, 1124818);
}

export function reviewedZip(t, app, saved, documents = 2) {
  let archive;
  return async () => {
    const preview = await app('export', saved);
    archive ??= preview.sha256;
    assert.equal(preview.sha256, archive);
    const { cwd, contents } = await extract(t, app, preview);
    assert.doesNotMatch(contents.toString(), /part-\d+\.js|group-\d+\.js|nested\.json|A11YQUEST_TEST_SECCOMP/);
    const { plan } = JSON.parse(readFileSync(join(cwd, 'replay.json')));
    assert.equal(plan.scripts.length, documents);
    for (const pin of plan.scripts.slice(1)) assert.equal(Object.keys(pin).length, 1);
    return { cwd, plan };
  };
}

export async function checkReplay(cwd, reject, report, confirmed = 0) {
  const run = replayExtraction(cwd);
  if (reject) {
    await assert.rejects(run, { code: 1, stdout: /^indeterminate / });
    const replay = replayResult(cwd);
    report(replay);
    assert.ok(Array.isArray(replay.unassisted.confirmed));
    assert.equal(replay.unassisted.confirmed.length, confirmed);
    return replay;
  }
  const replay = await run.catch(error => {
    report(replayResult(cwd));
    throw error;
  });
  report(replay);
  return replay;
}
