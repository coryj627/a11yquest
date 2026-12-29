import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import test from 'node:test';
import { chromium } from '../ilts-04/node_modules/@playwright/test/index.mjs';
import { virtual } from './comparison-browser.mjs';
import { fingerprint } from './application-runtime.mjs';
import { assessDocument } from './document-compatibility.mjs';
import { edition, external, index, trails, walks } from './article-edition.fixture.mjs';
import { documents, resource, selectorFile } from './multipage-assets.mjs';
import { articleGuard, inventory, providerFile } from './article-dependencies.mjs';

test('the publication reproduces the observed declaration mix and both earlier stops', async t => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const site = edition();
  for (const path of ['/', index, trails.path, walks.path]) {
    const report = await assessDocument(browser, Buffer.from(site.get(path)), virtual, AbortSignal.timeout(5000));
    assert.deepEqual([report.documentGate, report.fileGate], ['rootAttributes', 'linkShape']);
    assert(report.rootLanguage && report.forms && report.decoratedLinks && report.metadata && report.otherLinks);
    assert(report.elements <= 512 && report.fileAttributes.extraStyleAttributes);
    assert.deepEqual([report.nonDeferredLocalScripts, report.inlineScripts, report.fileAttributes.asyncScripts], [2, 1, 1]);
    assert.deepEqual(report.styles, { total: 6, local: 3, external: 3, other: 0, query: 3, outsideHead: 0 });
    assert.deepEqual(report.scripts, { total: 3, local: 2, external: 1, other: 0, query: 2, outsideHead: 0 });
  }
});

test('only the publication trial permits one integer version on a first-party script or stylesheet', () => {
  for (const path of ['/news/site.js', '/site.min.css']) {
    const plain = resource(path);
    const tagged = path + '?v=12';
    const file = resource(tagged, plain.type, true);
    assert.equal(file.path, tagged);
    assert.equal(file.type, plain.type);
    assert.notEqual(file.id, plain.id);
    assert.notEqual(file.id, resource(path + '?v=13', plain.type, true).id);
    assert.throws(() => resource(tagged));
    for (const query of ['?v', '?v=', '?v=00', '?v=012', '?v=1234', '?v=a', '?v=1.0', '?v=%31', '?v=1#',
      '?v=1&v=2', '?v=1&key=2', '?token=2', '?V=1', '?v=1?x']) {
      assert.throws(() => resource(path + query, plain.type, true), query);
    }
  }
  for (const path of ['/', '/story', '/page.html', '/a.svg', '/a.woff2', '/api/a.js', '/x/../a.css']) {
    assert.throws(() => resource(path + '?v=1', undefined, true), path);
  }
});

const local = [['/layout.css?v=1', 'stylesheet'], ['/theme.js?v=1', 'script']];
const third = external.map((url, i) => [url, i === 3 ? 'script' : 'stylesheet']);
test('a version never grants an external read or an ambiguous declaration', () => {
  const declared = inventory([...local, ...third], virtual);
  assert.deepEqual(declared.map(f => f.blocked), [false, false, true, true, true, true]);
  for (const entries of [local, [...third, third[0]], [...third, ['https://other.example.org/extra.js', 'script']],
    [third[3], local[0], local[0]], [...Array(65).fill(third[0])]]) assert.throws(() => inventory(entries, virtual));
  for (const path of ['http://static.example.org/extra.js', virtual + '/same.js', external[3] + '?v=1',
    'https://assets.example.org/admin/data.js', '//static.example.org/extra.js', 'https://127.0.0.1/extra.js',
    'https://static.example.org/style.css', 'https://user@static.example.org/a.js']) {
    assert.throws(() => inventory([[path, 'script']], virtual));
  }
});

// Drop one otherwise valid event at a time without adding a test switch to the runner.
test('one missing failure cannot be supplied by another channel', async () => {
  const url = virtual + '/';
  const entries = [third[3]];
  const files = new Map([[url, { dependencies: inventory(entries, virtual) }]]);
  for (const omit of ['none', 'request', 'network', 'element', 'response', 'initiator']) {
    const guard = articleGuard(virtual, files);
    const session = new EventEmitter();
    let key;
    session.send = async (command, value) => {
      if (command === 'Runtime.addBinding') key = value.name;
    };
    const failures = [];
    await guard.install(session, reason => failures.push(reason));
    const emit = (name, fields) => session.emit('Network.' + name, { frameId: 'root', loaderId: 'new', ...fields });
    emit('requestWillBeSent', { requestId: 'd', type: 'Document', request: { url } });
    emit('responseReceived', { requestId: 'd', type: 'Document', response: { url } });
    session.emit('Runtime.executionContextCreated', { context: { name: key, id: 2,
      auxData: { frameId: 'root', isDefault: false } } });
    const report = text => session.emit('Runtime.bindingCalled', {
      name: key, executionContextId: 2, payload: key + ' ' + text,
    });
    const address = external[3];
    const script = { requestId: 's', type: 'Script' };
    emit('requestWillBeSent', { ...script, request: { url: address }, documentURL: url,
      initiator: { type: omit === 'initiator' ? 'script' : 'parser', url } });
    const errorText = 'net::ERR_BLOCKED_BY_CLIENT';
    const request = { url: () => address, resourceType: () => 'script', headers: () => ({}),
      isNavigationRequest: () => false, postDataBuffer: () => null, failure: () => ({ errorText }) };
    await guard.deny({ request: () => request, abort: async code => assert.equal(code, 'blockedbyclient') });
    if (omit !== 'request') guard.failed(request);
    if (omit !== 'network') emit('loadingFailed', { ...script, errorText });
    if (omit !== 'element') report('error script ' + address);
    if (omit === 'response') emit('responseReceived', { ...script, response: { url: address } });
    report('ready ' + JSON.stringify(entries));
    guard.confirm();
    assert.equal(failures.length === 0, omit === 'none', omit);
  }
});

test('scope binds the provider origin, path and type independently of arrival order', () => {
  const ids = external.map(url => providerFile(url, virtual).id).sort();
  const plan = { start: '/', input: 'keyboard', names: ['Guides', 'Forest trails'], external: ids };
  assert.equal(documents(plan).length, 1);
  const first = providerFile(external[3], virtual);
  assert.notEqual(first.id, resource(first.path).id);
  assert.notEqual(first.id, providerFile('https://another.example.org' + first.path, virtual).id);
  assert.throws(() => providerFile(external[3], virtual, 'stylesheet'));
  assert.throws(() => providerFile('https://another.example.org/page.html', virtual));
  assert.throws(() => documents({ ...plan, limited: true }));
  for (const values of [[], [ids[0], ids[0]], [...ids, ids[0]], ['no'], ids.toReversed()]) {
    assert.throws(() => documents({ ...plan, external: values }));
  }
  assert(inventory([...local, ...third.toReversed()], virtual, ids).every(file => !file.blocked));
  assert.throws(() => inventory([...local, ...third.slice(1)], virtual, ids), /Outside provider scope/);
});

test('a paused provider read waits only for its own validated native request', async t => {
  const owner = virtual + '/';
  const ids = external.map(url => providerFile(url, virtual).id).sort();
  const files = new Map([[owner, { dependencies: inventory(third, virtual, ids) }]]);
  const guard = articleGuard(virtual, files, ids);
  const session = new EventEmitter();
  session.send = async () => {};
  const failures = [];
  await guard.install(session, reason => failures.push(reason));
  const emit = (name, fields) => session.emit('Network.' + name, { frameId: 'main', loaderId: 'one', ...fields });
  emit('requestWillBeSent', { requestId: 'd', type: 'Document', request: { url: owner } });
  emit('responseReceived', { requestId: 'd', type: 'Document', response: { url: owner } });
  const event = { documentURL: owner, type: 'Stylesheet', initiator: { type: 'parser', url: owner } };
  const send = (i, overrides) => emit('requestWillBeSent', { ...event, request: { url: external[i] },
    requestId: String(i), ...overrides });
  const waiting = guard.beforeRead(external[0], 'stylesheet', owner);
  send(1);
  send(0);
  await waiting;
  await guard.beforeRead(external[1], 'stylesheet', owner);
  await assert.rejects(guard.beforeRead(external[1], 'stylesheet', owner + 'different'));
  assert.deepEqual(failures, []);
  send(2, { requestId: '1' });
  send(2, { loaderId: 'two' });
  send(2, { initiator: { type: 'script', url: owner } });
  send(2, { frameId: 'another' });
  assert.equal(failures.length, 4);
  // In the real trial the browser keeps the loop alive during this wait.
  const keepAlive = setTimeout(() => {}, 2000);
  t.after(() => clearTimeout(keepAlive));
  await assert.rejects(guard.beforeRead(external[2], 'stylesheet', owner), { name: 'AbortError' });
  emit('responseReceived', { requestId: '0', type: 'Stylesheet', loaderId: 'x', response: { url: external[0] } });
  assert.equal(failures.length, 5);
});

test('an exact catalog can bind a typed endpoint without opening general query access', () => {
  const base = 'https://static.example.org/client/load';
  const url = base + '?edition=7';
  const js = selectorFile(url, 'script', virtual);
  const css = selectorFile(url, 'stylesheet', virtual);
  assert.notEqual(js.id, css.id);
  assert.equal(js.headers['content-type'], 'text/javascript');
  assert.equal(css.headers['content-type'], 'text/css');
  assert.equal(js.path, '/client/load?edition=7');
  assert.throws(() => providerFile(url, virtual));
  assert.throws(() => resource('/layout.css?edition=1.2', 'stylesheet', true));
  const local = selectorFile('/layout.css?edition=1.2', 'stylesheet', virtual);
  const entries = [[url, 'script'], [local.path, 'stylesheet']];
  assert.equal(inventory(entries, virtual, [js.id], [js.id, local.id]).length, 2);
  assert.throws(() => inventory(entries, virtual, [js.id], [js.id]), /Selector outside catalog/);
  assert.throws(() => inventory(entries, virtual, [js.id], [css.id, local.id]), /Selector outside catalog/);
  for (const selector of ['?edition=', '?edition=0', '?edition=01', '?edition=1.222', '?edition=1%20',
    '?edition=1#', '?edition=1&theme=blue', '?edition=1234', '?token=1', '?edition=2&edition=2',
    '?theme=checkout&edition=7', '?theme=style+red&edition=7', '?edition=1\n']) {
    assert.throws(() => selectorFile(base + selector, 'stylesheet', virtual));
  }
  for (const path of ['/script.js', '/api/asset.css', base + '.js', base + '/../other', virtual + '/endpoint',
    'https://other.example.org/logout', 'https://other.example.org/api/asset',
    'https://127.0.0.1/vendor', 'http://static.example.org/load']) {
    assert.throws(() => selectorFile(path + '?edition=7', 'stylesheet', virtual));
  }
  assert.throws(() => selectorFile(url, 'document', virtual));
});

test('HTML discovery checks provider permissions before locking a visit to its exact file set', () => {
  const provider = 'https://static.example.org';
  const roles = ['script', 'stylesheet'].map(kind => fingerprint([provider, kind])).sort();
  const plan = { names: ['Guides', 'Forest trails'], start: '/', input: 'click', external: roles, fromHTML: true };
  assert.equal(documents(plan).length, 1);
  assert.throws(() => documents({ ...plan, catalog: roles }));
  assert.throws(() => documents({ ...plan, external: undefined }));
  const script = [provider + '/load?edition=7', 'script'];
  const css = [provider + '/design?edition=2', 'stylesheet'];
  const another = [provider + '/another?edition=1', 'script'];
  const first = ['/first.css?edition=1', 'stylesheet'];
  const other = ['/other.css?edition=2', 'stylesheet'];
  const state = {};
  const check = (entries, scope = state) => inventory(entries, virtual, roles, undefined, scope);
  for (const files of [[css], [script], [script, css, another], [script, css, first, other]]) {
    assert.throws(() => check(files));
    assert.deepEqual(state, {});
  }
  check([script, css]);
  const original = state.providers;
  assert.match(original, /^[a-f0-9]{64}$/);
  check([css, first, script]);
  assert.equal(state.providers, original);
  assert.throws(() => check([script, css, other]), /Changed local edition/);
  assert.throws(() => check([another, css]), /Changed provider set/);
  assert.equal(state.providers, original);

  // Origin and type alone cannot prove which file was intended for a new
  // visit. Keep this counterexample alongside the positive controls.
  const fresh = {};
  check([another, css], fresh);
  assert.notEqual(fresh.providers, original);
});
