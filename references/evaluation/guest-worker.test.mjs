import assert from 'node:assert/strict';
import test from 'node:test';
import { boundedInventory } from './bounded-inventory.mjs';
import { startupWorker } from './mapped-delivery.mjs';
import { denseRegistration, path, registration, row } from './module-fixture.mjs';

const base = new URL('../ilts-04/package.json', import.meta.url);
const program = startupWorker({ selective: true });
const input = (source = registration('1,()=>{}'), size = 65537) => Buffer.from(source.padEnd(size));
const data = code => 'data:text/javascript,' + encodeURIComponent(code);
const error = { message: 'Startup inventory unavailable' };

function fresh(source = program) {
  const controller = new AbortController(), counts = {};
  const series = boundedInventory(source, base, counts, 'guest');
  const send = bytes => series.prepare(bytes, controller.signal);
  return { ...series, counts, send, controller };
}

test('one worker per guest returns the same complete independent inventories as seven workers', async () => {
  const files = [
    input(denseRegistration(4000)), input(registration('52,' + row(path, 73))),
    input(), input(), input(registration('41,t=>{t.A(52);t.A(52);t.A(50+2)}')),
    input(registration('52,' + row(path, 74))), input('/*é🌿*/' + ' '.repeat(65536) + registration('1,t=>t.A(52)')),
  ];
  const control = boundedInventory(program, base, {}, 'budget');
  await Promise.all(files.map(bytes => control.prepare(bytes, new AbortController().signal)));
  const guests = [fresh(), fresh()];
  const threads = [];
  for (const guest of guests) {
    process.once('worker', worker => threads.push(worker));
    await Promise.all([...files.map(guest.send), guest.finish()]);
    assert.deepEqual(guest.counts.parserWorker, { starts: 1, exits: 1 });
    for (const bytes of files) {
      assert.deepEqual(guest.entries.get(bytes), control.entries.get(bytes));
      assert(!guest.entries.has(Buffer.from(bytes)));
    }
    assert.notEqual(guest.entries.get(files[2]), guest.entries.get(files[3]));
    assert.equal(guest.entries.get(files[0]).keys.length, 4000);
    assert.equal(guest.entries.get(files[4]).requests.length, 3);
    assert.throws(() => guest.send(input()), error);
  }
  assert.notEqual(threads[0], threads[1]);
  assert.notEqual(guests[0].entries.get(files[0]), guests[1].entries.get(files[0]));
});

test('malformed input stops the queue and cannot populate another slot', async () => {
  const guest = fresh();
  const files = [input(), input('const privateSource = ;'), input()];
  const results = await Promise.allSettled(files.map(guest.send));
  assert.deepEqual(results.map(r => r.status), ['fulfilled', 'rejected', 'rejected']);
  await assert.rejects(guest.finish(), error);
  assert.deepEqual(files.map(bytes => guest.entries.has(bytes)), [true, false, false]);
  assert.equal(guest.counts.inventory.detail, 'syntax');
  assert.equal(guest.counts.inventory.at, 2);
  assert.throws(() => guest.send(input()), error);
  assert.deepEqual(guest.counts.parserWorker, { starts: 1, exits: 1 });
  assert.doesNotMatch(JSON.stringify(guest.counts), /private|Error|stack/);
});

test('mutated queued bytes cannot supply another result', async () => {
  const guest = fresh(), bytes = input();
  const results = Promise.allSettled([guest.send(input()), guest.send(bytes)]);
  bytes.fill(32);
  await results;
  await assert.rejects(guest.finish(), error);
  assert.equal(guest.counts.inventory.detail, 'identity');
  assert.equal(guest.counts.inventory.at, 2);
  assert(!guest.entries.has(bytes));
});

for (const [detail, code] of [
  ['identity', 'send(at + 1, digest)'], ['identity', 'send(at, "bad")'],
  ['identity', 'send(at, digest); send(at, digest)'],
  ['invalid', 'send(at, digest, {keys:["bad"]})'],
  ['keys', 'send(at, digest, {keys:Array.from({length:4097}, (_,i)=>i)})'],
  ['invalid', 'send(at, digest, {keys:[1,1]})'],
  ['invalid', 'send(at, digest, {requests:[{requester:1,key:2,site:99999}]})'],
  ['invalid', 'send(at, digest, {requests:[{requester:1,key:2,site:65537}]})'],
  ['invalid', 'send(at, digest, {rows:[{key:1,id:3,path:"bad",site:10}]})'],
  ['invalid', 'send(at, digest, {rows:[{key:2,id:3,path:"/_next/static/chunks/a.js",site:10}]})'],
  ['exception', 'throw Error("private")'], ['exit', 'process.exit(0)'], ['file', ''],
]) test('refuse worker reply ' + (code || 'timeout'), async () => {
  const guest = fresh(data(`import { parentPort } from 'node:worker_threads';
    import { hash } from 'node:crypto';
    parentPort.on('message', ({ at, bytes }) => {
      const digest = hash('sha256', bytes);
      const send = (at, digest, override) =>
        parentPort.postMessage({at,digest,entry:{keys:[1],requests:[],rows:[],...override}});
      ${code}
    });`));
  // The site at 65537 falls inside the UTF-8 bytes but outside the source.
  const source = registration('1,t=>{t.A(2);return "é"}');
  const last = input(source);
  assert.equal(last.length, 65538);
  await Promise.allSettled([guest.send(input(source)), guest.send(last)]);
  await assert.rejects(guest.finish(), error);
  assert(!guest.entries.has(last));
  assert.equal(guest.counts.inventory.detail, detail);
  assert.deepEqual(guest.counts.parserWorker, { starts: 1, exits: 1 });
});

for (const idle of [true, false]) test('abort ' + (idle ? 'idle' : 'active') + ' worker', async () => {
  const guest = fresh(idle ? program : data('setInterval(()=>{},1000)'));
  const first = guest.send(input());
  if (idle) await first;
  else await new Promise(resolve => setImmediate(resolve));
  guest.controller.abort();
  if (!idle) await assert.rejects(first, error);
  await assert.rejects(guest.finish(), error);
  assert.deepEqual(guest.counts.parserWorker, { starts: 1, exits: 1 });
  assert.equal(guest.counts.inventory.detail, 'cancelled');
});

test('worker memory and aggregate deadline do not reset between files', async t => {
  let now = 0;
  t.mock.method(performance, 'now', () => now);
  const guest = fresh();
  let limits;
  process.once('worker', worker => { limits = worker.resourceLimits; });
  await guest.send(input());
  assert.equal(limits.maxOldGenerationSizeMb, 64);
  assert.equal(limits.maxYoungGenerationSizeMb, 8);
  assert.equal(limits.stackSizeMb, 4);
  now = 3000;
  await assert.rejects(guest.send(input()), error);
  await assert.rejects(guest.finish(), error);
  assert.equal(guest.counts.inventory.detail, 'series');
  assert.deepEqual(guest.counts.parserWorker, { starts: 1, exits: 1 });
});

test('five consecutive dense files at the byte and key ceilings close within one guest', async () => {
  const guest = fresh();
  for (let i = 1; i <= 5; i++) {
    const first = i * 10000;
    const bytes = input(denseRegistration(4096, first), 262144);
    await guest.send(bytes);
    const { keys } = guest.entries.get(bytes);
    assert.deepEqual(keys, Array.from({ length: 4096 }, (_, k) => first + k));
  }
  await guest.finish();
  assert.equal(guest.counts.inventory.bytes, 1280 * 1024);
  assert.deepEqual(guest.counts.parserWorker, { starts: 1, exits: 1 });
});

test('same per-file and aggregate limits, including the exact ceilings', async t => {
  const rows = Array.from({ length: 700 }, (_, i) => (1000 + i) + ',' +
    row('static/release/chunks/a-long-private-asset-name-' + i + '.js', 2000 + i));
  for (const [detail, prior, last] of [
    ['size', 1, Buffer.alloc(262145)], ['count', 8, input()], ['bytes', 5, input()],
    ['keys', 1, input(denseRegistration(4097))], ['output', 1, input(registration(rows.join(',')))],
    ['calls', 1, input(registration('1,t=>{' + 't.A(2);'.repeat(33) + '}'))],
  ]) await t.test(detail, async () => {
    const guest = fresh();
    for (let i = 0; i < prior; i++) {
      // The final admission in this case exceeds the series by one byte.
      const length = detail === 'bytes' ? (i === 4 ? 196608 : 262144) : 65537;
      await guest.send(input(undefined, length));
    }
    await assert.rejects(async () => guest.send(last), error);
    await assert.rejects(guest.finish(), error);
    assert.equal(guest.counts.inventory.detail, detail);
    assert.equal(guest.counts.inventory.parsed, prior);
    assert.deepEqual(guest.counts.parserWorker, { starts: 1, exits: 1 });
  });
});
