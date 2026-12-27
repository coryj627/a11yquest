import { child, file, positionFixture, registration, startup } from './module-fixture.mjs';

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

export function overlapWorker(t, net, remainingPriorWorkers = 0) {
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
      return code;
    });
    started.resolve();
  }
  function attach(session) {
    session.on('Fetch.requestPaused', event => {
      if (event.request.url.endsWith(child)) held.resolve();
    });
    session.once('close', held.resolve);
  }
  process.on('worker', overlap);
  process.once('trial-assets', attach);
  t.after(() => process.off('worker', overlap));
  t.after(() => process.off('trial-assets', attach));
}
