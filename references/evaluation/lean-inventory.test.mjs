import assert from 'node:assert/strict';
import test from 'node:test';
import { boundedInventory } from './bounded-inventory.mjs';
import { startupWorker } from './mapped-delivery.mjs';
import { denseRegistration, path, registration, row } from './module-fixture.mjs';

const base = new URL('../ilts-04/package.json', import.meta.url);
const signal = new AbortController().signal;
const original = startupWorker();
const selective = startupWorker({ selective: true });
const bytes = source => Buffer.from(source.padEnd(65537));

async function inspect(input, program, refusal) {
  const counts = {};
  const parser = boundedInventory(program, base, counts, 'budget');
  if (refusal) {
    await assert.rejects(async () => parser.prepare(input, signal), /inventory unavailable/);
    assert.equal(counts.inventory.detail, refusal);
    assert(!parser.entries.has(input));
    return;
  }
  await parser.prepare(input, signal);
  assert.equal(counts.inventory.parsed, 1);
  const entry = parser.entries.get(input);
  assert(entry);
  return entry;
}

async function compare(source, refusal) {
  const input = bytes(source);
  const expected = await inspect(input, original, refusal);
  const actual = await inspect(input, selective, refusal);
  assert.deepEqual(actual, expected);
  return actual;
}

test('both workers produce identical keys, rows and exact offsets through the end of the file', async () => {
  assert.notEqual(original, selective);
  const source = registration('1,2,()=>".A(52) 🌿",41,t=>{t.A(52);t.A(52)},' +
    '3,()=>"' + 'z'.repeat(65536) + '",52,' + row(path, 73) + ',4,t=>t.B(1),5,t=>t.A(52)');
  const entry = await compare(source);
  assert.deepEqual(entry.keys, [1, 2, 41, 3, 52, 4, 5]);
  assert.deepEqual(entry.requests.map(c => c.requester), [41, 41, 5]);
  assert.deepEqual(entry.requests.map(c => c.site), [...source.matchAll(/t\.A/g)].map(m => m.index + 2));
  assert.equal(entry.rows.length, 1);
  assert.equal(entry.rows[0].site, source.indexOf('t.l(') + 2);
  assert(entry.rows[0].site > 65536 && entry.requests.at(-1).site > 65536);
});

test('scope filtering retains unresolved calls, shadowing and mutations', async t => {
  for (const [name, code, expected] of [
    ['nested closure', '41,t=>{return ()=>t.A(52)}', 41],
    ['shadowed receiver', '41,t=>{((t)=>t.A(52))(t)}', null],
    ['later assignment', '41,t=>{t.A(52); t=other}', null],
    ['shared factory', '40,41,t=>t.A(52)', null],
    ['default parameter', '41,(t=other.A(52))=>{}', null],
    ['escaped name', '41,t=>t.\\u0041(52)', 41],
    ['computed input', '41,t=>t.A(50+2)', 41],
  ]) await t.test(name, async () => {
    const entry = await compare(registration('1,()=>{},' + code + ',52,' + row(path, 73) + ',2,()=>{}'));
    assert.equal(entry.requests.length, 1);
    assert.equal(entry.requests[0].requester, expected);
    assert.equal(entry.requests[0].key, name === 'computed input' ? null : 52);
    assert.equal(entry.rows.length, 1);
  });
});

test('wrapper bindings and calls outside registered factories are retained', async () => {
  const source = '((Promise=outside.A(52))=>{' +
    registration('1,()=>{},41,t=>t.A(52),52,' + row(path, 73)) + '})();';
  const entry = await compare(source);
  assert.deepEqual(entry.requests.map(r => r.requester), [null, 41]);
  assert.deepEqual(entry.rows, []);
});

test('both workers refuse invalid, ambiguous and excessive registrations', async t => {
  const complete = registration('1,t=>"' + 'x'.repeat(65537) + '"');
  for (const [name, source, reason] of [
    ['syntax after limit', complete + '(', 'syntax'],
    ['second registration', complete + registration('2,t=>{}'), 'unsupported'],
    ['duplicate final key', complete.replace(']);', ',1,()=>{}]);'), 'unsupported'],
    ['non-factory tail', complete.replace(']);', ',3,other]);'), 'unsupported'],
    ['excess keys', registration(Array.from({ length: 4097 }, (_, i) => i + 1).join(',') + ',()=>{}'), 'keys'],
    ['excess calls', registration('1,t=>{' + 't.A(5);'.repeat(33) + '}'), 'calls'],
    ['file size', complete.padEnd(262145), 'size'],
  ]) await t.test(name, () => compare(source, reason));
});

test('a dense registration retains its final owner and late literal call', async () => {
  const source = denseRegistration(4000).replace(']);', ',41,t=>t.A(52),52,' + row(path, 73) + ']);');
  const entry = await inspect(bytes(source), selective);
  assert.deepEqual(entry.keys, [...Array.from({ length: 4000 }, (_, i) => i + 1000), 41, 52]);
  assert.deepEqual(entry.requests, [{ requester: 41, key: 52, site: source.indexOf('t.A(') + 2 }]);
  assert.deepEqual(entry.rows, [{ key: 52, path: '/_next/' + path, id: 73, site: source.indexOf('t.l(') + 2 }]);
});
