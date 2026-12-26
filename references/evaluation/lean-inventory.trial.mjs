// #297. Run on its own. Sample the actual bounded worker from the host.
// The largest sample is neither a continuous high-water mark nor process RSS.
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import test from 'node:test';
import { boundedInventory } from './bounded-inventory.mjs';
import { startupWorker } from './mapped-delivery.mjs';
import { denseRegistration, path, row, workerSizes } from './module-fixture.mjs';

const base = new URL('../ilts-04/package.json', import.meta.url);
const programs = { original: startupWorker(), selective: startupWorker({ selective: true }) };
const signal = new AbortController().signal;

async function measure(bytes, mode) {
  const counts = {};
  const series = boundedInventory(programs[mode], base, counts, 'budget');
  let finished = false, sampling, sampleError, largest = 0;
  async function sample(worker) {
    while (!finished) {
      const stats = await worker.getHeapStatistics();
      largest = Math.max(largest, stats.used_heap_size);
      await delay(5);
    }
  }
  function watch(worker) {
    worker.once('online', () => {
      sampling = sample(worker).catch(error => {
        if (error.code !== 'ERR_WORKER_NOT_RUNNING') sampleError = error;
      });
    });
  }
  process.once('worker', watch);
  try {
    await series.prepare(bytes, signal);
  } catch (error) {
    assert.equal(error.message, 'Startup inventory unavailable');
    assert.equal(counts.inventory.detail, 'memory');
    assert(!series.entries.has(bytes));
  } finally {
    finished = true;
    process.off('worker', watch);
    await sampling;
  }
  if (sampleError) throw sampleError;
  assert(largest > 0);
  return { entry: series.entries.get(bytes), largest, ...counts.inventory };
}

for (const [shape, count] of [
  ['plain', 1600], ['plain', 3200], ['plain', 4000], ['mixed', 4000], ['all relevant', 1600],
]) test(shape + ' with ' + count + ' factories', async t => {
  let source = denseRegistration(count);
  if (shape === 'mixed') source = source.replace(']);', ',41,t=>t.A(52),52,' + row(path, 73) + ']);');
  // Every factory needs binding checks, even though no call is a supported row.
  if (shape === 'all relevant') source = source.replaceAll('const value=', 't.l(0);const value=');
  const bytes = Buffer.from(source.padEnd(workerSizes[5]));
  assert.equal(bytes.length, workerSizes[5]);
  const keys = Array.from({ length: count }, (_, i) => 1000 + i);
  if (shape === 'mixed') keys.push(41, 52);
  for (let run = 1; run <= 8; run++) {
    let reference;
    for (const mode of run % 2 ? ['original', 'selective'] : ['selective', 'original']) {
      const { entry, ...metrics } = await measure(bytes, mode);
      t.diagnostic(JSON.stringify({ shape, count, run, mode, ...metrics }));
      if (!entry) continue;
      assert.deepEqual(entry.keys, keys);
      assert.equal(entry.requests.length, Number(shape === 'mixed'));
      assert.equal(entry.rows.length, Number(shape === 'mixed'));
      if (reference) assert.deepEqual(entry, reference);
      reference = entry;
    }
  }
});
