// #293. Run separately to measure the effect of source structure under
// unchanged V8 limits. The number of factories is not a portable threshold.
import assert from 'node:assert/strict';
import test from 'node:test';
import { boundedInventory } from './bounded-inventory.mjs';
import { startupWorker } from './mapped-delivery.mjs';
import { denseRegistration, registration, workerSizes } from './module-fixture.mjs';

const base = new URL('../ilts-04/package.json', import.meta.url);
const program = startupWorker();
const signal = new AbortController().signal;

for (const shape of ['simple', 'syntax', 1600, 3200, 4000]) {
  test('sixth input with fixed byte lengths, ' + shape, async t => {
    const counts = {};
    const series = boundedInventory(program, base, counts, 'budget');
    for (const [index, size] of workerSizes.entries()) {
      let source = registration((index + 12) + ',t=>{}');
      if (index === 5 && typeof shape === 'number') source = denseRegistration(shape);
      if (index === 5 && shape === 'syntax') source += '(';
      const bytes = Buffer.from(source.padEnd(size));
      assert.equal(bytes.length, size);
      try {
        await series.prepare(bytes, signal);
      } catch (error) {
        assert.equal(error.message, 'Startup inventory unavailable');
        assert(!series.entries.has(bytes));
        break;
      }
      assert(series.entries.has(bytes));
    }
    const stats = counts.inventory;
    t.diagnostic(JSON.stringify({ shape, ...stats }));
    if (shape === 'syntax' || stats.stop) {
      assert.equal(stats.stop, 'worker');
      assert.equal(stats.at, 6);
      assert.equal(stats.parsed, 5);
      assert.equal(stats.bytes, 941850);
      if (shape !== 'syntax') assert.equal(typeof shape, 'number');
      assert.equal(stats.detail, shape === 'syntax' ? 'syntax' : 'memory');
    } else {
      assert.equal(stats.parsed, 7);
      assert.equal(stats.bytes, 1124818);
    }
  });
}
