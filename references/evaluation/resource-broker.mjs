// #225. Evaluation only. The synthetic authority, origin, path scheme and
// transport are fixed here. No browser or provider supplies a URL to fetch.
import assert from 'node:assert/strict';
import { hash, sign, verify } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { destination, documentBytes, publicAddress } from '../../skills/a11yquest-playwright/scripts/public-guest.mjs';
import { unsafeGuestAction } from '../../skills/a11yquest-playwright/scripts/interactive.mjs';
import { inlineFileProblem } from '../../skills/a11yquest-playwright/scripts/inline-disposition.mjs';
import { start, transport } from '../playwright/document-transport.mjs';

const digest = data => hash('sha256', data);
const pathFor = pin => '/assets/' + pin.slice(0, 16) + '.js';
const lifetime = 300_000;
const scriptHeaders = { 'content-type': 'text/javascript', 'content-disposition': 'inline' };

// Publisher side only. The fixture builder knows the two files. The broker
// gets only the verification key from the operator and bytes from transport.
export function release(privateKey, { shell, parent, ui }, alter = row => row) {
  const child = pathFor(digest(ui));
  const loader = parent.replace('/ui.js', child);
  const first = pathFor(digest(loader));
  const html = shell.replace('/parent.js', first);
  const files = alter(['fixture-v1', start, Date.now() + lifetime, digest(html), digest(loader), digest(ui)]);
  const payload = JSON.stringify(files);
  const proof = sign(null, Buffer.from(payload), privateKey).toString('base64url');
  const response = (body, headers) => ({
    body, headers, fields: Object.fromEntries(Object.entries(headers).map(([key, value]) => [key, [value]])),
  });
  return {
    '/': response(html, { 'content-type': 'text/html', 'x-lab-files': payload, 'x-lab-proof': proof }),
    [first]: response(loader, { ...scriptHeaders }),
    [child]: response(ui, { ...scriptHeaders }),
  };
}

// Read one authenticated, short-lived inventory from the already authorized
// document response. A valid signature alone cannot enlarge the grammar.
function inventory(headers, body, key) {
  const payload = headers['x-lab-files'];
  const proof = headers['x-lab-proof'];
  assert(typeof payload === 'string' && payload.length <= 512 && /^[\x20-\x7e]+$/.test(payload) &&
    typeof proof === 'string' && /^[A-Za-z0-9_-]{86}$/.test(proof) &&
    verify(null, Buffer.from(payload), key, Buffer.from(proof, 'base64url')), 'signature');
  const row = JSON.parse(payload);
  assert(Array.isArray(row) && row.length === 6 && row[0] === 'fixture-v1' && row[1] === start &&
    JSON.stringify(row) === payload && Number.isSafeInteger(row[2]) &&
    row.slice(3).every(value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value)), 'inventory');
  const [, , expires, document, parent, child] = row;
  const remaining = expires - Date.now();
  assert(remaining > 0 && remaining <= lifetime, 'expiry');
  assert(digest(body) === document, 'document');
  assert(pathFor(parent) !== pathFor(child), 'duplicate');
  const scripts = [parent, child].map(pin => {
    const url = publicAddress(new URL(pathFor(pin), start).href);
    assert(!unsafeGuestAction(url.pathname), 'path');
    return { url, pin };
  });
  // Sign and check expiry on every acquisition. A renewal cannot alter any
  // other field on replay, even if a signing key still trusts both builds.
  const version = digest(JSON.stringify([row[0], row[1], document, parent, child]));
  return { expires, scripts, version };
}

// A trial always installs the repository's simulated DNS and HTTPS. Keep the
// grant in a private closure and consume it synchronously, even on failure.
export function brokerLab(mock, publicKey, task) {
  assert(publicKey.type === 'public' && publicKey.asymmetricKeyType === 'ed25519', 'authority');
  const net = transport(mock);
  const authority = digest(publicKey.export({ type: 'spki', format: 'der' }));
  const scope = digest(JSON.stringify(['offline-bundle-v1', authority, start, task]));
  function approve(purpose, prior) {
    assert((purpose === 'visit' && prior === undefined) ||
      (purpose === 'replay' && prior?.scope === scope && typeof prior.release === 'string' &&
        /^[a-f0-9]{64}$/.test(prior.release)), 'scope');
    const expected = prior?.release;
    const until = Date.now() + lifetime;
    let used = false;
    return async (render, cancel) => {
      assert(!used, 'spent');
      used = true;
      assert(Date.now() < until, 'grant');
      const timeout = AbortSignal.timeout(30_000);
      let signal = cancel ? AbortSignal.any([cancel, timeout]) : timeout;
      const counts = { requests: 0 };
      signal.throwIfAborted();
      const first = publicAddress(start);
      const pins = await destination(first.hostname);
      let expiry = Infinity;
      function active() {
        signal.throwIfAborted();
        assert(Date.now() < expiry, 'expiry');
      }
      async function read(url, script) {
        active();
        const current = await destination(url.hostname);
        assert(isDeepStrictEqual(current, pins), 'address');
        active();
        return documentBytes(url, pins[0], signal, counts, async response => {
          const { headers, headersDistinct: fields } = response;
          const names = script ? Object.keys(scriptHeaders) : ['content-type', 'x-lab-files', 'x-lab-proof'];
          assert(response.statusCode === 200 && Object.keys(headers).length === names.length &&
            names.every(name => typeof headers[name] === 'string' && isDeepStrictEqual(fields?.[name], [headers[name]])),
            'headers');
          if (script) assert(!inlineFileProblem(response, url) && isDeepStrictEqual(headers, scriptHeaders), 'script');
          else assert(headers['content-type'] === 'text/html', 'type');
          const chunks = [];
          let size = 0;
          for await (const chunk of response) {
            active();
            size += chunk.length;
            assert(size <= 2 * 1024 * 1024, 'size');
            chunks.push(chunk);
          }
          assert(response.complete, 'incomplete');
          const body = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(Buffer.concat(chunks));
          return { body, headers };
        });
      }

      const { headers, body } = await read(first, false);
      const files = inventory(headers, body, publicKey);
      expiry = files.expires;
      signal = AbortSignal.any([signal, AbortSignal.timeout(Math.max(0, expiry - Date.now()))]);
      assert(expected === undefined || expected === files.version, 'changed release');
      // All reads finish before the first byte goes to a browser. A page
      // cannot select a host address, send a credential or schedule a GET.
      const entries = [[start, 'document', { 'content-type': 'text/html' }, body]];
      for (const { url, pin } of files.scripts) {
        const file = await read(url, true);
        assert(digest(file.body) === pin, 'integrity');
        entries.push([url.href, 'script', { ...scriptHeaders }, file.body]);
      }
      active();
      const outcome = await render(entries, signal);
      active();
      return { binding: Object.freeze({ scope, release: files.version }), outcome };
    };
  }
  return { net, approve };
}
