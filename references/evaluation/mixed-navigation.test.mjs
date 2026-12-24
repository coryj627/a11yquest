import assert from 'node:assert/strict';
import test from 'node:test';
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
