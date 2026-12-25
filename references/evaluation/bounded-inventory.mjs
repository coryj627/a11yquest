// #287. Assemble trusted parser code when building the disposable guest.
// Page bytes travel only as worker data. Only a complete inventory may cross
// back, never source text, ASTs or a partially parsed prefix.
export function inventoryWorker(registration, mapping) {
  const source = [
    "import { parentPort, workerData } from 'node:worker_threads';",
    'const trialBase = new URL(workerData.base);',
    registration.toString(), mapping.split('// Check the loader')[0],
    'const entry = mappingEntries(workerData.bytes, true, true);',
    'const valid = entry && entry.keys.length <= 4096 && entry.requests.length <= 32 &&',
    '  Buffer.byteLength(JSON.stringify(entry)) <= 65536;',
    'parentPort.postMessage(valid ? entry : null);',
  ].join('\n');
  return 'data:text/javascript;base64,' + Buffer.from(source).toString('base64');
}

// Embedded only in the synthetic inventory mode. A separate worker per file
// makes termination independent of parser progress. Serialize jobs so that
// the memory ceiling applies even when the browser starts seven at once.
export function boundedInventory(program, base, counts) {
  const { Worker } = process.getBuiltinModule('node:worker_threads');
  const { once } = process.getBuiltinModule('node:events');
  const stats = counts.inventory = { files: 0, bytes: 0, parsed: 0, ms: 0 };
  const entries = new WeakMap();
  let tail = Promise.resolve(), deadline;
  function stop(rule) {
    stats.stop ??= rule;
    throw Error('Startup inventory unavailable');
  }
  async function parse(bytes, signal) {
    signal.throwIfAborted();
    const began = performance.now();
    const remaining = Math.floor(deadline - began);
    if (remaining < 1) stop('time');
    const timeout = AbortSignal.timeout(Math.min(remaining, 1000));
    const worker = new Worker(new URL(program), {
      workerData: { base: String(base), bytes: Uint8Array.from(bytes) },
      env: {}, execArgv: [],
      resourceLimits: { maxOldGenerationSizeMb: 64, maxYoungGenerationSizeMb: 8, stackSizeMb: 4 },
    });
    let entry;
    try {
      [entry] = await once(worker, 'message', { signal: AbortSignal.any([signal, timeout]) });
    } catch {
      stop(timeout.aborted ? 'time' : 'worker');
    } finally {
      await worker.terminate();
      stats.ms += Math.ceil(performance.now() - began);
    }
    signal.throwIfAborted();
    if (timeout.aborted || performance.now() >= deadline) stop('time');
    if (!entry) stop('registration');
    entries.set(bytes, entry);
    stats.parsed++;
  }
  return {
    entries,
    prepare(bytes, signal) {
      if (bytes.length > 256 * 1024) stop('file');
      if (++stats.files > 8 || (stats.bytes += bytes.length) > 1024 * 1024) stop('total');
      deadline ??= performance.now() + 3000;
      tail = tail.then(() => parse(bytes, signal));
      return tail;
    },
  };
}
