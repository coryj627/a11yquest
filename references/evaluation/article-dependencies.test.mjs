import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import test from 'node:test';
import { chromium } from '../ilts-04/node_modules/@playwright/test/index.mjs';
import { virtual } from './comparison-browser.mjs';
import { assessDocument } from './document-compatibility.mjs';
import { edition, external, index, trails, walks } from './article-edition.fixture.mjs';
import { resource } from './multipage-assets.mjs';
import { articleGuard, inventory } from './article-dependencies.mjs';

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
