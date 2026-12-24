import assert from 'node:assert/strict';
import test from 'node:test';
import { createRequire } from 'node:module';
import { publicLinks, registration } from './public-navigation.mjs';
import { digest } from './deployed-assets.mjs';
import { linkKinds, linkModule } from './mixed-navigation.mjs';
import { start } from '../playwright/document-transport.mjs';

const path = '[project]/node_modules/next/dist/client/app-dir/link.js';
const mapping = (source, id = 41) => 'const m = {"clientModules":{' +
  JSON.stringify(path) + ':e(' + id + ',l[0])' + source + '}};';

test('the pinned Link import must be literal and unique without executing the manifest', () => {
  const valid = mapping('');
  assert.equal(linkModule(Buffer.from(valid + 'throw Error();')), 41);
  for (const invalid of [
    valid.replace(path, path + '.bak'), valid.replace('e(41', 'other(41'), mapping('', 'lookup()'),
    mapping(',"other":e(41,l[0])'), mapping(',' + JSON.stringify(path) + ':e(1,l[0])'),
    mapping(',...more'), valid + valid.replace('m =', 'n ='), valid + ' '.repeat(65536),
  ]) assert.throws(() => linkModule(Buffer.from(invalid)));
});

const links = [start + 'one', start + 'two', start + 'three'];
const menu = [
  ['$', 'a', null, { href: '/one', children: 'One' }],
  ['$', '$La', null, { href: '/two', children: 'Two' }],
  ['$', '$La', null, { href: '/three', children: 'Three', prefetch: false }],
];
function input(items = menu, extra = '') {
  const child = (type, children) => ['$', type, null, { children }];
  const nav = child('nav', items);
  const html = child('html', child('body', [child('header', nav)]));
  const r = child('$1', [[], html]);
  const root = { c: ['', ''], q: '', t: { t: { d: { r } } } };
  const records = 'a:I[41,["$2"],""]\n0:' + JSON.stringify(root) + '\n' + extra;
  const scripts = [records.slice(0, 12), records.slice(12)].map(s => 'self.__next_f.push(' + JSON.stringify([1, s]) + ')');
  return { view: { scripts, source: start, links }, pin: { module: 41, payload: digest(JSON.stringify(scripts)) } };
}
const classify = ({ view, pin }) => linkKinds(view, pin, digest);

test('rotate behaviors without changing link names, URLs or positions', () => {
  assert.deepEqual(classify(input(menu, '7:X\n7:C\n')), ['document', 'prefetch', 'on-click']);
  const shifted = structuredClone(menu);
  shifted[0][1] = '$La';
  shifted[1][3].prefetch = false;
  shifted[2][1] = 'a';
  delete shifted[2][3].prefetch;
  assert.deepEqual(classify(input(shifted)), ['prefetch', 'on-click', 'document']);
});

test('unknown and ambiguous component records cannot fall back to ordinary navigation', () => {
  for (const alter of [
    items => { items[0][3].prefetch = false; },
    items => { items[2][3].prefetch = true; },
    items => { items[1][1] = '$Lother'; },
    items => { items[0][3].onClick = 'handler'; },
    items => { items[2][3].href = '/one'; },
    items => { items[1][3].href = '/unknown'; },
    items => items.reverse(), items => items.pop(),
  ]) {
    const changed = structuredClone(menu);
    alter(changed);
    assert.throws(() => classify(input(changed)));
  }
  for (const extra of ['0:{}', 'a:I[41,[],""]', 'a:C', '9:C', '9:X', '9:X\n9:C\n9:C', '9:X\n9:I[1,[],""]']) {
    assert.throws(() => classify(input(menu, extra)));
  }
});

test('require the same payload, module, source and rendered links on every read', () => {
  for (const change of [
    x => x.view.scripts.pop(), x => { x.pin.payload = '0'.repeat(64); },
    x => { x.pin.module = 21; }, x => { x.view.source += 'other'; },
    x => { x.view.links = [links[0], links[0], links[2]]; },
    x => { x.view.links = links.toReversed(); },
    x => {
      x.view.scripts[0] += ';throw Error()';
      x.pin.payload = digest(JSON.stringify(x.view.scripts));
    },
  ]) {
    const x = input();
    change(x);
    assert.throws(() => classify(x));
  }
});

const parser = createRequire(new URL('../ilts-04/package.json', import.meta.url));
const client = '/_next/static/chunks/client.js';
const factory = '()=>{throw Error({useLinkStatus:1,onClick:2,prefetch:3})}';
function bundle(body = '41,' + factory) {
  return Buffer.from('(()=>{(globalThis.TURBOPACK||(globalThis.TURBOPACK=[])).push([' +
    '"object"==typeof document?document.currentScript:void 0,' + body + '])})()');
}

test('read only literal registrations in the referenced public chunk without executing the factory', () => {
  // Even inert or throwing code could supply these names. This correlation
  // alone must never count as evidence of an interaction.
  assert.equal(registration(bundle(), 41, parser), true);
  assert.equal(registration(bundle('73,' + factory), 73, parser), true);
  for (const bytes of [
    bundle('42,' + factory), bundle('41,' + factory + ',41,' + factory),
    bundle('id(),' + factory), bundle('41,()=>{},42,' + factory),
    bundle('41,' + factory.replace('prefetch', 'unknown')),
    Buffer.from('other();' + bundle()), Buffer.alloc(65537),
  ]) assert.equal(registration(bytes, 41, parser), false);
});

function visible() {
  const url = new URL(client, start).href;
  const { view, pin } = input(menu, '2:' + JSON.stringify(client) + '\n');
  delete pin.module;
  const bytes = bundle();
  const script = { url, hash: digest(bytes), startLine: 0, startColumn: 0, endLine: 0, endColumn: bytes.length };
  const doc = {
    url: start, requests: new Map([[url, { received: true, type: 'Script' }]]),
    scripts: new Map([['s', script]]), deliveries: new Map([[url, bytes]]),
  };
  const event = () => ({ type: 'click', once: false, passive: false, useCapture: false,
    lineNumber: 0, columnNumber: 8, scriptId: 's' });
  const reports = [[], [event()], [event()]];
  const session = {
    async send(method, { nodeId, objectId }) {
      switch (method) {
        case 'DOM.getDocument': return { root: { nodeId: 10 } };
        case 'DOM.querySelectorAll': return { nodeIds: [1, 2, 3] };
        case 'DOM.getAttributes': return { attributes: ['href', menu[nodeId - 1][3].href] };
        case 'DOM.resolveNode': return { object: { objectId: String(nodeId) } };
        case 'DOMDebugger.getEventListeners': return { listeners: reports[Number(objectId) - 1] };
        case 'Runtime.releaseObjectGroup': return;
        default: throw Error(method);
      }
    },
  };
  return { doc, reports, view, pin, script, url, read: () => publicLinks(session, doc, view, pin, digest, parser) };
}

test('public predictions require both the original document and current browser evidence', async () => {
  const original = visible();
  assert.throws(() => classify(original));
  const { kinds, evidence } = await original.read();
  assert.deepEqual(kinds, ['document', 'prefetch', 'on-click']);
  assert.equal((await visible().read()).evidence, evidence);
  const moved = visible();
  for (const [report] of moved.reports.slice(1)) report.columnNumber++;
  assert.notEqual((await moved.read()).evidence, evidence);
  for (const alter of [
    x => { x.pin.module = 41; },
    x => { x.doc.url += 'other'; },
    x => { x.doc.requests.get(x.url).received = false; },
    x => x.doc.deliveries.set(x.url, bundle('42,' + factory)),
    x => x.doc.scripts.clear(),
    x => x.doc.scripts.set('other', x.script),
    x => { x.script.hash = digest('changed'); },
    x => { x.reports[0] = x.reports[1]; },
    x => { x.reports[1] = []; },
    x => { x.reports[1][0].columnNumber++; },
    x => { x.reports[1][0].scriptId = 'other'; },
    x => { x.reports[1][0].passive = true; },
    x => { x.reports[1][0].lineNumber = 2; },
  ]) {
    const x = visible();
    alter(x);
    await assert.rejects(x.read());
  }
});
