import assert from 'node:assert/strict';
import { execFileSync, fork } from 'node:child_process';
import { channel } from 'node:diagnostics_channel';
import { once } from 'node:events';
import { constants, copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { copyBuild } from './comparison-host.mjs';
import { segmentChunks } from './dependency-records.mjs';
import { extract } from '../playwright/zip.mjs';
import { onDemandBundle } from './application-guest.mjs';

const build = process.env.A11YQUEST_COMPARISON_BUILD;

// Count actual host HTTP starts independently from the broker's counters.
// Only the parent emits these events, never the Next process or Chromium.
export async function observed(expected, run, inspect, start = '/', servers) {
  const reads = [];
  const events = channel('http.client.request.start');
  const record = ({ request }) => reads.push({
    method: request.method, host: request.host, port: request.getHeader('host'),
    url: request.path, headers: request.getHeaderNames(),
  });
  events.subscribe(record);
  try {
    const result = await run();
    if (expected === undefined) expected = result.receipts.length;
    return result;
  } finally {
    events.unsubscribe(record);
    inspect?.(reads);
    if (expected !== undefined) assert.equal(reads.length, expected);
    if (reads.length) {
      assert.equal(reads[0].url, start);
      if (servers) assert(reads.every(read => servers.has(read.port)), 'Outside local servers');
      else assert.equal(new Set(reads.map(read => read.port)).size, 1);
      for (const { method, host, headers } of reads) {
        assert.equal(method, 'GET');
        assert.equal(host, '127.0.0.1');
        assert(headers.every(key => ['host', 'accept', 'rsc', 'next-router-prefetch',
          'next-router-segment-prefetch', 'next-url'].includes(key)));
      }
    }
  }
}

// Host process. Only a reviewed package with the matching grant may request
// identifiers. The child never learns which local port serves the deployment.
export async function runZip(cwd, review, session, options = {}) {
  const { PATH, HOME, TMPDIR, A11YQUEST_TEST_SECCOMP } = process.env;
  const child = fork('references/evaluation/on-demand-replay.mjs',
    ['--allow-once', options.key ?? review], {
      cwd, execArgv: [], timeout: 45000, env: { PATH, HOME, TMPDIR, A11YQUEST_TEST_SECCOMP },
      stdio: ['ignore', 'ignore', 'pipe', 'ipc'],
    });
  child.stderr.resume();
  let ready = false, stopped = false, observation;
  const stop = () => {
    stopped = true;
    session.cancel();
    if (child.connected) child.disconnect();
  };
  child.on('message', async message => {
    if (stopped) return;
    try {
      if (!ready) {
        assert.deepEqual(message, { review });
        ready = true;
      } else if (observation || message === 'cancel') stop();
      else if (message === 'arrive') session.arrive();
      else if (Array.isArray(message?.links)) {
        const response = await session.predict(message.links, message.proof);
        options.alterKeys?.(response);
        if (!stopped) child.send({ key: 'prediction', response }, error => { if (error) stop(); });
      } else if (typeof message === 'string' && /^[a-f0-9]{64}$/.test(message)) {
        const response = await session.read(message);
        options.alter?.(response, message);
        if (!stopped) child.send({ key: message, response }, error => { if (error) stop(); });
      } else {
        assert(typeof message?.observation === 'string' && /^[a-f0-9]{64}$/.test(message.observation));
        observation = message.observation;
      }
    } catch { stop(); }
  });
  const [code] = await once(child, 'exit');
  assert(code === 0 && !stopped && ready && observation, 'ZIP stopped');
  return observation;
}

// An extracted directory supplied by a page or copied review JSON cannot
// stand in for the host's verified offline installation.
const prepared = new WeakSet();

export function reviewedZip(zip, review) {
  assert(prepared.has(zip) && zip.review === review, 'Unknown review');
}

export async function prepareZip(t, journey) {
  const zip = onDemandBundle(journey);
  const { cwd, contents } = await extract(t, () => zip, zip);
  for (const text of ['node:http', 'route.continue(', 'on-demand-broker.mjs', 'comparison-site.mjs', build,
    process.env.A11YQUEST_CONTEXT_BUILD, process.env.A11YQUEST_BOOK_BUILD, 'multipage-host.mjs',
    'next-router-state-tree=', 'chromium.launchPersistentContext', 'data:image/', 'broker-requirements.mjs',
    'deployed-assets.mjs', 'segmentChunks', 'next/dist/', '.segment.rsc',
    'public-host.mjs', 'public-host-lab.mjs', 'return-witness.mjs', 'untrusted-visit.mjs'].filter(Boolean)) {
    assert(!contents.includes(text));
  }
  const { PATH, HOME, TMPDIR } = process.env;
  execFileSync('npm', ['ci', '--ignore-scripts', '--offline', '--no-audit', '--no-fund'],
    { cwd, env: { PATH, HOME, TMPDIR }, timeout: 45000, stdio: 'pipe' });
  const handle = Object.freeze({ cwd, review: zip.review });
  prepared.add(handle);
  return handle;
}

// Change one module's public address only in the router's response. The
// copy has identical startup HTML, scripts, stylesheet and link layout.
export function alternate(t) {
  const copy = join(copyBuild(t, build), '.next');
  const segment = name => join(copy, 'server/app', name + '.segments', name === 'index' ? '' : name, '__PAGE__.segment.rsc');
  const old = readFileSync(segment('shop'));
  const changes = segmentChunks(old).difference(segmentChunks(readFileSync(segment('index'))));
  assert.equal(changes.size, 1);
  const [path] = changes;
  const replacement = path.replace(/[^/]+\.js$/, name => 'z' + name.slice(1));
  assert.notEqual(path, replacement);
  const original = old.toString();
  const changed = original.replaceAll(path, replacement);
  assert(!changed.includes(path) && segmentChunks(Buffer.from(changed)).has(replacement));
  copyFileSync(join(copy, path.slice('/_next/'.length)), join(copy, replacement.slice('/_next/'.length)),
    constants.COPYFILE_EXCL);
  writeFileSync(segment('shop'), changed);
  return copy;
}
