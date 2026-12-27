// #287. Assemble trusted parser code when building the disposable guest.
// Page bytes travel only as worker data. Only a complete inventory or a
// fixed refusal label may cross back, never source text or exception details.
export function inventoryLimit(entry) {
  if (entry.keys.length > 4096) return 'keys';
  if (entry.requests.length > 32) return 'calls';
  if (entry.rows.length > 65536 || Buffer.byteLength(JSON.stringify(entry)) > 65536) return 'output';
}

export function inventoryWorker(registration, mapping, selective = false) {
  const source = [
    "import { parentPort, workerData } from 'node:worker_threads';",
    'const trialBase = new URL(workerData.base);',
    inventoryLimit.toString(), registration.toString(), mapping.split('// Check the loader')[0],
    `function inspect(bytes) {
      try {
        const entry = mappingEntries(bytes, true, true, ${selective === true});
        if (!entry) return 'unsupported';
        return inventoryLimit(entry) ?? entry;
      } catch (error) {
        if (error?.code === 'ERR_ENCODING_INVALID_ENCODED_DATA') return 'encoding';
        if (error instanceof SyntaxError) return 'syntax';
        if (error instanceof RangeError) return 'range';
        return 'parser';
      }
    }
    if (workerData.reuse) {
      const { hash } = process.getBuiltinModule('node:crypto');
      parentPort.on('message', ({ at, bytes }) => {
        parentPort.postMessage({ at, digest: hash('sha256', bytes), entry: inspect(bytes) });
      });
    } else parentPort.postMessage(inspect(workerData.bytes));`,
  ].join('\n');
  return 'data:text/javascript;base64,' + Buffer.from(source).toString('base64');
}

// Serialize workers both after shutdown and in the synthetic guest.
// Only the isolated budget trial selects the larger aggregate ceiling.
export function boundedInventory(program, base, counts, mode) {
  const { Worker } = process.getBuiltinModule('node:worker_threads');
  const { once } = process.getBuiltinModule('node:events');
  const reuse = mode === 'guest';
  const limit = reuse || mode === 'budget' ? 1280 * 1024 : 1024 * 1024;
  const stats = counts.inventory = { files: 0, bytes: 0, parsed: 0, ms: 0 };
  const entries = new WeakMap();
  let tail = Promise.resolve(), deadline;
  const digest = bytes => process.getBuiltinModule('node:crypto').hash('sha256', bytes);
  const limits = { maxOldGenerationSizeMb: 64, maxYoungGenerationSizeMb: 8, stackSizeMb: 4 };
  function launch(data) {
    return new Worker(new URL(program), {
      workerData: { base: String(base), ...data }, env: {}, execArgv: [], resourceLimits: limits,
    });
  }

  // #319. Only this inventory owns the worker and its single reply slot.
  // Keep the parser loaded between jobs. No tree or result is a new input.
  const lifecycle = reuse && (counts.parserWorker = { starts: 0, exits: 0 });
  let guest, pending, closing, owner, expiry, sealed = false;
  function close() {
    if (!reuse || closing) return closing;
    clearTimeout(expiry);
    owner?.removeEventListener('abort', cancel);
    pending?.reject();
    pending = undefined;
    closing = guest ? guest.terminate() : Promise.resolve();
    return closing;
  }
  function fail(rule, detail, at) {
    if (!stats.stop) Object.assign(stats, { stop: rule, detail, at });
    close();
  }
  function cancel() {
    if (!closing) fail('worker', 'cancelled', pending?.at ?? stats.files);
  }
  async function finish() {
    sealed = true;
    try { await tail; } finally { await close(); }
    if (stats.stop || owner?.aborted) stop('worker', 'cancelled', stats.files);
    if (performance.now() >= deadline) stop('time', 'series', stats.files);
    if (lifecycle.starts !== lifecycle.exits || stats.parsed !== stats.files) stop('worker', 'exit', stats.files);
  }
  async function inspect(bytes, at, fingerprint, timeout, timer) {
    if (!guest) {
      guest = launch({ reuse: true });
      lifecycle.starts++;
      guest.on('error', error => fail('worker',
        error?.code === 'ERR_WORKER_OUT_OF_MEMORY' ? 'memory' : 'exception', pending?.at ?? stats.files));
      guest.on('exit', () => {
        lifecycle.exits++;
        if (!closing) fail('worker', 'exit', pending?.at ?? stats.files);
      });
      guest.on('message', value => {
        if (!pending || value?.at !== pending.at || value.digest !== pending.fingerprint) {
          return fail('worker', 'identity', pending?.at ?? stats.files);
        }
        pending.resolve(value.entry);
        pending = undefined;
      });
    }
    const expired = () => fail('time', timer, at);
    timeout.addEventListener('abort', expired, { once: true });
    try {
      return await new Promise((resolve, reject) => {
        pending = { resolve, reject, at, fingerprint };
        guest.postMessage({ at, bytes: Uint8Array.from(bytes) });
      });
    } finally {
      timeout.removeEventListener('abort', expired);
    }
  }
  // A matching job and digest identify the input. Validate the result
  // separately before letting it influence any other file's prediction.
  function validate(entry, bytes, at) {
    const invalid = () => stop('worker', 'invalid', at);
    let limit;
    try { limit = inventoryLimit(entry); } catch { invalid(); }
    if (limit) stop('registration', limit, at);
    const keys = new Set(entry.keys);
    if (Object.keys(entry).length !== 3 || keys.size !== entry.keys.length) invalid();
    for (const key of keys) if (!Number.isSafeInteger(key) || key < 0) invalid();
    if (!entry.requests.length && !entry.rows.length) return;
    // Babel positions index the decoded string in UTF-16 code units.
    let length;
    try { length = new TextDecoder('utf-8', { fatal: true }).decode(bytes).length; }
    catch { invalid(); }
    const position = site => Number.isSafeInteger(site) && site >= 0 && site < length;
    const literal = id => Number.isSafeInteger(id) && id > 0;
    for (const call of entry.requests) {
      if (!position(call?.site) || Object.keys(call).length !== 3 ||
          !(call.requester === null || keys.has(call.requester)) ||
          !(call.key === null || literal(call.key))) invalid();
    }
    for (const row of entry.rows) {
      if (!position(row?.site) || Object.keys(row).length !== 4 || !keys.has(row.key) ||
          !literal(row.id) || typeof row.path !== 'string' ||
          !/^\/_next\/static\/(?:[\w-]+\/)?chunks\/[\w~-]+\.js$/.test(row.path)) invalid();
    }
  }
  // Capture the ordinal when queued. Later admissions and cancellations
  // must not overwrite the reason or attribute it to another input.
  function stop(rule, detail, at) {
    fail(rule, detail, at);
    throw Error('Startup inventory unavailable');
  }
  async function parse(bytes, signal, at, fingerprint) {
    if (stats.stop || signal.aborted) stop('worker', 'cancelled', at);
    const began = performance.now();
    const remaining = Math.floor(deadline - began);
    if (remaining < 1) stop('time', 'series', at);
    const timeout = AbortSignal.timeout(Math.min(remaining, 1000));
    const timer = remaining <= 1000 ? 'series' : 'file';
    let worker, reply;
    try {
      if (reuse) reply = [await inspect(bytes, at, fingerprint, timeout, timer)];
      else {
        worker = launch({ bytes: Uint8Array.from(bytes) });
        const options = { signal: AbortSignal.any([signal, timeout]) };
        // A worker can exit without emitting either a message or an error.
        reply = await Promise.race([
          once(worker, 'message', options),
          once(worker, 'exit', options).then(() => null),
        ]);
      }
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
    if (reuse && digest(bytes) !== fingerprint) stop('worker', 'identity', at);
    if (!reply) stop('worker', 'exit', at);
    const [entry] = reply;
    if (['encoding', 'syntax', 'range', 'parser'].includes(entry)) stop('worker', entry, at);
    if (['unsupported', 'keys', 'calls', 'output'].includes(entry)) stop('registration', entry, at);
    if (!Array.isArray(entry?.keys) || !Array.isArray(entry.requests) || !Array.isArray(entry.rows)) {
      stop('worker', 'invalid', at);
    }
    if (reuse) {
      validate(entry, bytes, at);
      const now = performance.now();
      if (now >= deadline) stop('time', 'series', at);
      if (now - began >= 1000) stop('time', 'file', at);
    }
    entries.set(bytes, entry);
    stats.parsed++;
  }
  return {
    entries,
    ...(reuse ? { finish, cancel } : {}),
    prepare(bytes, signal) {
      if (reuse && (stats.stop || sealed || closing || (owner && owner !== signal))) {
        stop('worker', 'closed', stats.files + 1);
      }
      if (bytes.length > 256 * 1024) stop('file', 'size', stats.files + 1);
      const at = ++stats.files;
      if (at > 8) stop('total', 'count', at);
      if ((stats.bytes += bytes.length) > limit) stop('total', 'bytes', at);
      deadline ??= performance.now() + 3000;
      if (reuse && !owner) {
        owner = signal;
        owner.addEventListener('abort', cancel, { once: true });
        expiry = setTimeout(() => fail('time', 'series', pending?.at ?? stats.files), 3000);
      }
      const fingerprint = reuse && digest(bytes);
      tail = tail.then(() => parse(bytes, signal, at, fingerprint));
      return tail;
    },
  };
}
