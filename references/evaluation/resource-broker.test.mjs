import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import test from 'node:test';
import { address, start } from '../playwright/document-transport.mjs';
import { brokerLab, release } from './resource-broker.mjs';

const { privateKey, publicKey } = generateKeyPairSync('ed25519');
const other = generateKeyPairSync('ed25519');
const task = ['Open Exhibits', 'Stop on arrival'];
const source = { shell: '<script src="/parent.js"></script>', parent: 'load("/ui.js")', ui: 'show()' };
const publish = alter => release(privateKey, source, alter);
const noRender = () => assert.fail('unverified release reached the renderer');

test('one grant covers only the initial read and two fixed inputs with fresh destination checks', async t => {
  const { net, approve } = brokerLab(t.mock, publicKey, task);
  const run = approve('visit');
  assert.deepEqual(net.lookups, []);
  net.scripts = publish();
  const paths = Object.keys(net.scripts);
  const result = run(entries => {
    assert.deepEqual(net.requests, paths);
    assert.deepEqual(entries.map(([url]) => url), paths.map(path => new URL(path, start).href));
    assert.deepEqual(entries.map(entry => entry[3]), paths.map(path => net.scripts[path].body));
    assert.doesNotMatch(JSON.stringify(entries), /x-lab/);
  });
  await assert.rejects(run(noRender), /spent/);
  const { binding } = await result;
  assert.equal(net.lookups.length, 4);
  assert.equal(net.connections.length, 3);
  for (const options of net.connections) {
    assert.equal(options.method, 'GET');
    assert.equal(options.hostname, address);
    assert.equal(options.servername, new URL(start).hostname);
    assert.equal(options.rejectUnauthorized, true);
    assert.equal(options.agent, false);
    assert.deepEqual(Object.keys(options.headers).sort(), ['Accept', 'Accept-Encoding', 'Host']);
  }
  assert.deepEqual(Object.keys(binding), ['scope', 'release']);
  assert.throws(() => approve('replay'), /scope/);
  assert.throws(() => approve('visit', binding), /scope/);
  assert.throws(() => approve('replay', { ...binding, scope: 'other' }), /scope/);
  const replay = approve('replay', binding);
  net.scripts = release(privateKey, { ...source, ui: 'changed()' });
  await assert.rejects(replay(noRender), /changed release/);
  await assert.rejects(replay(noRender), /spent/);
  assert.deepEqual(net.requests, [...paths, '/']);
});

test('changed journey, mode or operator key cannot reuse the replay binding', async t => {
  const { net, approve } = brokerLab(t.mock, publicKey, task);
  net.scripts = publish();
  const { binding } = await approve('visit')(() => {});
  t.mock.restoreAll();
  for (const [key, route] of [[other.publicKey, task], [publicKey, [...task].reverse()], [publicKey, [...task, 'new mode']]]) {
    const fresh = brokerLab(t.mock, key, route);
    assert.throws(() => fresh.approve('replay', binding), /scope/);
    assert.deepEqual(fresh.net.lookups, []);
    t.mock.restoreAll();
  }
});

test('authority, inventory and initial response failures stop before a single dependency lookup', async t => {
  const { net, approve } = brokerLab(t.mock, publicKey, task);
  const cases = [
    ['page only', () => { net.scripts = { '/': { body: source.shell } }; }, /headers/],
    ['untrusted signer', () => { net.scripts = release(other.privateKey, source); }, /signature/],
    ['forged', doc => { doc.headers['x-lab-proof'] = doc.fields['x-lab-proof'][0] = 'A'.repeat(86); }, /signature/],
    ['duplicate field', doc => doc.fields['x-lab-files'].push('extra'), /headers/],
    ['changed document', doc => { doc.body += ' '; }, /document/],
    ['redirect', doc => { doc.status = 302; }, /headers/],
    ['cookie', doc => { doc.headers['set-cookie'] = 'guest=fixture'; }, /headers/],
    ['different page', () => { net.scripts = publish(row => row.with(1, start + 'other')); }, /inventory/],
    ['expired', () => { net.scripts = publish(row => row.with(2, Date.now() - 1)); }, /expiry/],
    ['long validity', () => { net.scripts = publish(row => row.with(2, Date.now() + 600000)); }, /expiry/],
    ['more files', () => { net.scripts = publish(row => [...row, row[4]]); }, /inventory/],
    ['duplicate', () => { net.scripts = publish(row => row.with(5, row[4])); }, /duplicate/],
    ['URL', () => { net.scripts = publish(row => row.with(5, start + 'other.js')); }, /inventory/],
    ['query', () => { net.scripts = publish(row => row.with(5, row[5] + '?value')); }, /inventory/],
  ];
  for (const [name, change, error] of cases) {
    net.scripts = publish();
    change(net.scripts['/']);
    const visit = approve('visit');
    await assert.rejects(visit(noRender), error, name);
    await assert.rejects(visit(noRender), /spent/);
    assert.deepEqual(net.requests.splice(0), ['/'], name);
    assert.equal(net.lookups.splice(0).length, 2, name);
  }
});

test('the host never supplies partial files to Chromium on response or transport failure', async t => {
  for (const [name, change, count, reason] of [
    ['reserved address', net => { net.answers = ['127.0.0.1']; }, 0, /destination/],
    ['DNS drift', net => { net.onRequest = () => { net.answers = ['93.184.216.35']; }; }, 1, /address/],
    ['peer mismatch', net => { net.onRequest = () => { net.peer = '93.184.216.35'; }; }, 1, /destination/],
    ['TLS', net => { net.onRequest = () => { net.authorized = false; }; }, 1, /destination/],
    ['incomplete', net => { net.onRequest = () => { if (net.requests.length === 3) net.complete = false; }; }, 3, /incomplete/],
    ['changed parent', (_, parent) => { parent.body += ' '; }, 2, /integrity/],
    ['changed child', (_, parent, child) => { child.body += ' '; }, 3, /integrity/],
    ['oversize', (_, parent) => { parent.body = 'x'.repeat(2 * 1024 * 1024 + 1); }, 2, /size/],
    ['attachment', (_, parent) => { parent.headers['content-disposition'] = parent.fields['content-disposition'][0] = 'attachment'; }, 2, /script/],
    ['wrong type', (_, parent) => { parent.headers['content-type'] = parent.fields['content-type'][0] = 'text/html'; }, 2, /script/],
    ['duplicate type', (_, parent) => parent.fields['content-type'].push('text/javascript'), 2, /headers/],
    ['redirect', (_, parent) => { parent.status = 307; }, 2, /headers/],
  ]) {
    const { net, approve } = brokerLab(t.mock, publicKey, task);
    net.scripts = publish();
    const paths = Object.keys(net.scripts);
    change(net, net.scripts[paths[1]], net.scripts[paths[2]]);
    await assert.rejects(approve('visit')(noRender), reason, name);
    assert.deepEqual(net.requests, paths.slice(0, count), name);
    t.mock.restoreAll();
  }
});

test('grant age, cancellation, and release expiry during acquisition stop the next read', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
  const { net, approve } = brokerLab(t.mock, publicKey, task);
  const expired = approve('visit');
  t.mock.timers.tick(300001);
  await assert.rejects(expired(noRender), /grant/);
  assert.deepEqual(net.lookups, []);
  const cancel = new AbortController();
  net.scripts = publish();
  net.onLookup = () => { if (net.lookups.length === 3) cancel.abort(); };
  await assert.rejects(approve('visit')(noRender, cancel.signal), { name: 'AbortError' });
  assert.deepEqual(net.requests.splice(0), ['/']);
  net.onLookup = undefined;
  net.onRequest = () => { if (net.requests.length === 2) t.mock.timers.tick(300001); };
  await assert.rejects(approve('visit')(noRender), /expiry/);
  assert.equal(net.requests.length, 2);
});

test('a renewed attestation still requires a fresh grant and the original files', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
  const { net, approve } = brokerLab(t.mock, publicKey, task);
  net.scripts = publish();
  const { binding } = await approve('visit')(() => {});
  t.mock.timers.tick(300001);
  const stale = approve('replay', binding);
  await assert.rejects(stale(noRender), /expiry/);
  assert.deepEqual(net.requests.splice(3), ['/']);
  net.scripts = publish();
  await assert.rejects(stale(noRender), /spent/);
  const renewed = await approve('replay', binding)(entries => entries.length);
  assert.equal(renewed.outcome, 3);
  assert.deepEqual(renewed.binding, binding);
  assert.deepEqual(net.requests.slice(3), Object.keys(net.scripts));
});

test('cancelling while a script is pending or a browser is active cannot yield a replay binding', async t => {
  const { net, approve } = brokerLab(t.mock, publicKey, task);
  net.scripts = publish();
  const pending = Promise.withResolvers();
  const first = new AbortController();
  net.onRequest = () => {
    if (net.requests.length === 2) net.hold = () => pending.resolve();
  };
  const run = approve('visit');
  const result = run(noRender, first.signal);
  await pending.promise;
  first.abort();
  await assert.rejects(result);
  await assert.rejects(run(noRender), /spent/);
  assert.equal(net.requests.length, 2);

  net.onRequest = net.hold = undefined;
  const second = new AbortController();
  const render = t.mock.fn((_, signal) => {
    second.abort();
    assert.ok(signal.aborted);
  });
  await assert.rejects(approve('visit')(render, second.signal), { name: 'AbortError' });
  assert.equal(render.mock.callCount(), 1);
  assert.equal(net.requests.length, 5);
});
