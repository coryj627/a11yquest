// #287. Assemble trusted parser code when building the disposable guest.
// Page bytes travel only as worker data. Only a complete inventory or a
// fixed refusal label may cross back, never source text or exception details.
export function inventoryWorker(registration, mapping, selective = false) {
  const source = [
    "import { parentPort, workerData } from 'node:worker_threads';",
    'const trialBase = new URL(workerData.base);',
    registration.toString(), mapping.split('// Check the loader')[0],
    `function inspect() {
      try {
        const entry = mappingEntries(workerData.bytes, true, true, ${selective === true});
        if (!entry) return 'unsupported';
        if (entry.keys.length > 4096) return 'keys';
        if (entry.requests.length > 32) return 'calls';
        if (Buffer.byteLength(JSON.stringify(entry)) > 65536) return 'output';
        return entry;
      } catch (error) {
        if (error?.code === 'ERR_ENCODING_INVALID_ENCODED_DATA') return 'encoding';
        if (error instanceof SyntaxError) return 'syntax';
        if (error instanceof RangeError) return 'range';
        return 'parser';
      }
    }
    parentPort.postMessage(inspect());`,
  ].join('\n');
  return 'data:text/javascript;base64,' + Buffer.from(source).toString('base64');
}

// Serialize workers both after shutdown and in the synthetic guest.
// Only the isolated budget trial selects the larger aggregate ceiling.
export function boundedInventory(program, base, counts, mode) {
  const { Worker } = process.getBuiltinModule('node:worker_threads');
  const { once } = process.getBuiltinModule('node:events');
  const limit = mode === 'budget' ? 1280 * 1024 : 1024 * 1024;
  const stats = counts.inventory = { files: 0, bytes: 0, parsed: 0, ms: 0 };
  const entries = new WeakMap();
  let tail = Promise.resolve(), deadline;
  // Capture the ordinal when queued. Later admissions and cancellations
  // must not overwrite the reason or attribute it to another input.
  function stop(rule, detail, at) {
    if (!stats.stop) Object.assign(stats, { stop: rule, detail, at });
    throw Error('Startup inventory unavailable');
  }
  async function parse(bytes, signal, at) {
    if (stats.stop || signal.aborted) stop('worker', 'cancelled', at);
    const began = performance.now();
    const remaining = Math.floor(deadline - began);
    if (remaining < 1) stop('time', 'series', at);
    const timeout = AbortSignal.timeout(Math.min(remaining, 1000));
    const timer = remaining <= 1000 ? 'series' : 'file';
    let worker, reply;
    try {
      worker = new Worker(new URL(program), {
        workerData: { base: String(base), bytes: Uint8Array.from(bytes) },
        env: {}, execArgv: [],
        resourceLimits: { maxOldGenerationSizeMb: 64, maxYoungGenerationSizeMb: 8, stackSizeMb: 4 },
      });
      const options = { signal: AbortSignal.any([signal, timeout]) };
      // A worker can exit without emitting either a message or an error.
      reply = await Promise.race([
        once(worker, 'message', options),
        once(worker, 'exit', options).then(() => null),
      ]);
    } catch (error) {
      if (timeout.aborted) stop('time', timer, at);
      if (signal.aborted) stop('worker', 'cancelled', at);
      if (error?.code === 'ERR_WORKER_OUT_OF_MEMORY') stop('worker', 'memory', at);
      stop('worker', worker ? 'exception' : 'start', at);
    } finally {
      await worker?.terminate();
      stats.ms += Math.ceil(performance.now() - began);
    }
    if (stats.stop || signal.aborted) stop('worker', 'cancelled', at);
    if (timeout.aborted || performance.now() >= deadline) stop('time', timer, at);
    if (!reply) stop('worker', 'exit', at);
    const [entry] = reply;
    if (['encoding', 'syntax', 'range', 'parser'].includes(entry)) stop('worker', entry, at);
    if (['unsupported', 'keys', 'calls', 'output'].includes(entry)) stop('registration', entry, at);
    if (!Array.isArray(entry?.keys) || !Array.isArray(entry.requests) || !Array.isArray(entry.rows)) {
      stop('worker', 'invalid', at);
    }
    entries.set(bytes, entry);
    stats.parsed++;
  }
  return {
    entries,
    prepare(bytes, signal) {
      if (bytes.length > 256 * 1024) stop('file', 'size', stats.files + 1);
      const at = ++stats.files;
      if (at > 8) stop('total', 'count', at);
      if ((stats.bytes += bytes.length) > limit) stop('total', 'bytes', at);
      deadline ??= performance.now() + 3000;
      tail = tail.then(() => parse(bytes, signal, at));
      return tail;
    },
  };
}
