import assert from 'node:assert/strict';
import test from 'node:test';
import { boundedInventory } from './bounded-inventory.mjs';
import { startupWorker } from './mapped-delivery.mjs';
import { registration, row } from './module-fixture.mjs';

const base = new URL('../ilts-04/package.json', import.meta.url);
const program = startupWorker();
const input = source => Buffer.from(source.padEnd(65537));
const data = code => 'data:text/javascript,' + encodeURIComponent(code);
const signal = new AbortController().signal;

async function refused(bytes, stop, detail, source = program) {
  const counts = {};
  const series = boundedInventory(source, base, counts, 'budget');
  await assert.rejects(series.prepare(bytes, signal), { message: 'Startup inventory unavailable' });
  assert.equal(series.entries.has(bytes), false);
  assert.equal(counts.inventory.stop, stop);
  assert.equal(counts.inventory.detail, detail);
  assert.equal(counts.inventory.at, 1);
  assert.doesNotMatch(JSON.stringify(counts), /private|\.js|https?:|Error|stack|data:/i);
}

test('worker diagnostics separate parser refusals from output bounds', async t => {
  const rows = Array.from({ length: 700 }, (_, i) => (1000 + i) + ',' +
    row('static/release/chunks/a-long-private-asset-name-' + i + '.js', 2000 + i));
  const modules = Array.from({ length: 4097 }, (_, i) => i + 1);
  for (const [stop, detail, bytes] of [
    ['worker', 'syntax', input('const privateSource = ;')],
    ['worker', 'encoding', Buffer.alloc(65537, 255)],
    ['registration', 'unsupported', input('void "privateSource"')],
    ['registration', 'keys', input(registration(modules.join(',') + ',()=>{}'))],
    ['registration', 'calls', input(registration('1,t=>{' + 't.A(2);'.repeat(33) + '}'))],
    ['registration', 'output', input(registration(rows.join(',')))],
  ]) await t.test(detail, () => refused(bytes, stop, detail));
});

test('worker diagnostics never forward error messages or exit values', async t => {
  const bytes = input(registration('1,()=>{}'));
  await t.test('start', () => refused(bytes, 'worker', 'start', 'invalid private source'));
  for (const [detail, code] of [
    ['exception', 'throw Error("private")'],
    ['exit', 'process.exit(7)'],
    ['invalid', 'import {parentPort} from "node:worker_threads";parentPort.postMessage("private")'],
    ['invalid', 'import {parentPort} from "node:worker_threads";parentPort.postMessage(undefined)'],
  ]) await t.test(detail, () => refused(bytes, 'worker', detail, data(code)));
});

test('worker diagnostics keep the first failing ordinal across queued jobs', async () => {
  const counts = {};
  const series = boundedInventory(program, base, counts, 'budget');
  const bytes = [input(registration('1,()=>{}')), input('const privateSource = ;'), input(registration('2,()=>{}'))];
  const results = await Promise.allSettled(bytes.map(b => series.prepare(b, signal)));
  assert.deepEqual(results.map(r => r.status), ['fulfilled', 'rejected', 'rejected']);
  assert.equal(counts.inventory.at, 2);
  assert.equal(counts.inventory.parsed, 1);
  assert.equal(counts.inventory.detail, 'syntax');
  assert(!series.entries.has(bytes[1]) && !series.entries.has(bytes[2]));
  await assert.rejects(async () => series.prepare(Buffer.alloc(262145), signal));
  assert.equal(counts.inventory.at, 2);
  assert.equal(counts.inventory.detail, 'syntax');
});

test('an aborted observation cannot publish a worker result or its cancellation reason', async () => {
  const counts = {};
  const controller = new AbortController();
  const series = boundedInventory(data('setInterval(()=>{},1000)'), base, counts, 'budget');
  const bytes = input('private');
  const job = series.prepare(bytes, controller.signal);
  setImmediate(() => controller.abort(Error('private')));
  await assert.rejects(job, { message: 'Startup inventory unavailable' });
  assert.equal(counts.inventory.detail, 'cancelled');
  assert(!series.entries.has(bytes));
  assert.doesNotMatch(JSON.stringify(counts), /private|Error|stack/i);
});

test('the three-second series deadline still covers queued work', async t => {
  let now = 0;
  t.mock.method(performance, 'now', () => now);
  const counts = {};
  const series = boundedInventory(program, base, counts, 'budget');
  const bytes = input(registration('1,()=>{}'));
  const job = series.prepare(bytes, signal);
  now = 3000;
  await assert.rejects(job, { message: 'Startup inventory unavailable' });
  assert.equal(counts.inventory.stop, 'time');
  assert.equal(counts.inventory.detail, 'series');
  assert.equal(counts.inventory.parsed, 0);
  assert(!series.entries.has(bytes));
});
