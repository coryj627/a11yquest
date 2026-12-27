import { appendFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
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

export function overlapWorker(t, net, remainingPriorWorkers = 0, delay = 0, first = child) {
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
    session.on('Fetch.requestPaused', event => {
      if (event.request.url.endsWith(first)) held.resolve();
    });
    session.once('close', held.resolve);
  }
  process.on('worker', overlap);
  process.once('trial-assets', attach);
  t.after(() => process.off('worker', overlap));
  t.after(() => process.off('trial-assets', attach));
}
