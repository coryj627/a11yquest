import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
// Controlled DNS and TLS responses for tests only. No transport override
// exists in the web API or in a generated script.
import dns from 'node:dns/promises';
import { EventEmitter } from 'node:events';
import https from 'node:https';
import { isIP } from 'node:net';
import { Readable } from 'node:stream';

export const address = '93.184.216.34';
export const start = 'https://field-station.example.org/';
export const home = '<h1>Welcome</h1><a href="/article">Read article</a>';

export function transport(mock) {
  const state = { answers: [address], lookups: [], connections: [], requests: [],
    status: 200, headers: {}, body: home };
  mock.method(dns, 'lookup', async hostname => {
    state.lookups.push(hostname);
    state.onLookup?.();
    const answers = state.nextAnswers ?? state.answers;
    state.nextAnswers = undefined;
    return answers.map(address => ({ address, family: isIP(address) }));
  });
  mock.method(https, 'request', (options, respond) => {
    state.connections.push(options);
    const req = new EventEmitter();
    const socket = new EventEmitter();
    socket.authorized = state.authorized ?? true;
    socket.remoteAddress = state.peer ?? options.hostname;
    req.destroy = error => req.emit('error', error);
    options.signal.addEventListener('abort', () => req.destroy(new Error()), { once: true });
    req.end = () => {
      state.requests.push(options.path);
      state.onRequest?.();
      if (state.hold) return state.hold(req, respond);
      const css = state.styles?.[options.path];
      const script = state.scripts?.[options.path];
      // Keep this one response outstanding until the guest cancels the read.
      // No clock, second request or change to the approved script bytes.
      if (script?.pending === true) return;
      const document = options.path === '/article' ? state.article ?? '<h1>Article</h1>' : state.body;
      const res = Readable.from([Buffer.from(script?.body ?? css ?? document)]);
      res.complete = state.complete ?? true;
      res.statusCode = script?.status ?? state.status;
      res.headers = { 'content-type': css === undefined ? 'text/html' : 'text/css', ...state.headers, ...script?.headers };
      if (script?.distinct) res.headersDistinct = { 'content-type': script.distinct };
      if (script?.fields) res.headersDistinct = script.fields;
      // Offline concurrency tests may queue this exact synthetic response.
      if (state.schedule) state.schedule(options.path, () => respond(res));
      else respond(res);
    };
    queueMicrotask(() => {
      req.emit('socket', socket);
      // A held handshake never reaches dispatch. The guest owns cancellation.
      if (state.connecting !== options.path) socket.emit('secureConnect');
    });
    return req;
  });
  return state;
}

// Supply synthetic DNS and HTTPS only in the isolated Playwright worker.
// Leave the exported script, grant and launcher unchanged.
export function simulateDocuments(dir, body, article, block = false, styles = {}, scripts = {}, viewport) {
  const transportURL = new URL(import.meta.url);
  writeFileSync(join(dir, 'playwright.config.mjs'), [
    "import { mock } from 'node:test';",
    'import { transport } from ' + JSON.stringify(transportURL.href) + ';',
    'const state = transport(mock);',
    'state.body = ' + JSON.stringify(body) + ';',
    'state.styles = ' + JSON.stringify(styles) + ';',
    'state.scripts = ' + JSON.stringify(scripts) + ';',
    'state.article = ' + JSON.stringify(article) + ';',
    block ? "state.onRequest = () => { state.answers = ['127.0.0.1']; };" : '',
    viewport ? 'export default { use: { viewport: ' + JSON.stringify(viewport) + ' } };' : 'export default {};',
  ].join('\n'));
}
