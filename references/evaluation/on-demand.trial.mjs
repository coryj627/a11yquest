import assert from 'node:assert/strict';
import { execFileSync, fork } from 'node:child_process';
import { channel } from 'node:diagnostics_channel';
import { once } from 'node:events';
import test from 'node:test';
import { extract } from '../playwright/zip.mjs';
import { onDemandBundle } from './application-guest.mjs';
import { chromium } from '../ilts-04/node_modules/@playwright/test/index.mjs';
import { fingerprint } from './application-runtime.mjs';
import { approve, deployment } from './on-demand-broker.mjs';
import { visit } from './on-demand-guest.mjs';

const build = process.env.A11YQUEST_COMPARISON_BUILD;

// Count actual host HTTP starts independently from the broker's counters.
// Only the parent emits these events, never the Next process or Chromium.
async function observed(expected, run) {
  const reads = [];
  const events = channel('http.client.request.start');
  const record = ({ request }) => reads.push({
    method: request.method, host: request.host, port: request.getHeader('host'),
    url: request.path, headers: request.getHeaderNames(),
  });
  events.subscribe(record);
  try {
    return await run();
  } finally {
    events.unsubscribe(record);
    assert.equal(reads.length, expected);
    if (expected) {
      assert.equal(reads[0].url, '/');
      assert.equal(new Set(reads.map(read => read.port)).size, 1);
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
async function runZip(cwd, review, session, options = {}) {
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
      else if (typeof message === 'string' && /^[a-f0-9]{64}$/.test(message)) {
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

async function prepareZip(t, journey) {
  const zip = onDemandBundle(journey);
  const { cwd, contents } = await extract(t, () => zip, zip);
  for (const text of ['node:http', 'route.continue(', 'on-demand-broker.mjs', 'comparison-site.mjs', build,
    'next-router-state-tree=', 'chromium.launchPersistentContext', 'data:image/']) {
    assert(!contents.includes(text));
  }
  const { PATH, HOME, TMPDIR } = process.env;
  execFileSync('npm', ['ci', '--ignore-scripts', '--offline', '--no-audit', '--no-fund'],
    { cwd, env: { PATH, HOME, TMPDIR }, timeout: 45000, stdio: 'pipe' });
  return { cwd, review: zip.review };
}

for (const input of ['keyboard', 'click']) {
  test('on-demand Home to Blog and independently brokered ZIP by ' + input, { skip: !build, timeout: 120000 }, async t => {
    const owner = await deployment(build);
    const explore = approve(owner, input);
    const journey = await observed(31, () => explore(t, async (session, plan) => {
      assert.equal(session.stats.reads, 0);
      const evidence = await visit(chromium, plan, owner.scope, session);
      assert.equal(evidence.home.images.length, 3);
      assert.equal(evidence.tabs.length, input === 'keyboard' ? 4 : 0);
      assert.equal(evidence.before.focusVisible, input === 'keyboard');
      assert.equal(evidence.after.focus, true);
      assert.equal(evidence.after.focusVisible, input === 'keyboard');
      if (input === 'keyboard') {
        assert.deepEqual(evidence.tabs.map(tab => tab.name), ['Skip to main content', 'ILoveThunderStorms', 'Home', 'Blog']);
        assert.match(evidence.before.link.outline[0], /^3px solid /);
        assert.deepEqual(evidence.before.link.outline, evidence.after.link.outline);
      }
      assert.equal(session.stats.verified, 31);
      t.diagnostic(JSON.stringify({ available: owner.count, visit: session.stats,
        width: evidence.home.clientWidth, link: evidence.after.link.box }));
      return fingerprint(evidence);
    }));
    await assert.rejects(explore(t), /Expired grant/);
    const { cwd, review } = await prepareZip(t, journey);
    const fresh = await deployment(build);
    const replay = approve(fresh, input, journey);
    const repeated = await observed(31, () => replay(t, async session => {
      assert.equal(session.stats.reads, 0);
      const observation = await runZip(cwd, review, session);
      t.diagnostic(JSON.stringify({ replay: session.stats }));
      return observation;
    }));
    assert.deepEqual(repeated, journey);
    const other = input === 'keyboard' ? 'click' : 'keyboard';
    assert.throws(() => approve(fresh, other, journey));
    assert.throws(() => approve(fresh, input, { ...journey, receipts: journey.receipts.slice(1) }));
    await assert.rejects(replay(t), /Expired grant/);
    if (input === 'keyboard') {
      // A stale approval never reaches the upstream. A change made after
      // host verification must also fail the extracted runner's own check.
      const probe = options => approve(fresh, input, journey)(t, session => runZip(cwd, review, session, options));
      await assert.rejects(observed(0, () => probe({ key: 'stale' })), /ZIP stopped/);
      await assert.rejects(observed(1, () => probe({
        alter(response) { response.data = Buffer.from('<h1>Changed</h1>').toString('base64'); },
      })), /ZIP stopped/);
    }
  });
}

test('a changed router parameter cannot cause an upstream read', { skip: !build }, async t => {
  const owner = await deployment(build);
  const grant = approve(owner, 'keyboard');
  await assert.rejects(observed(1, () => grant(t, async session => {
    await session.read(fingerprint({ source: '/', path: '/', type: 'document' }));
    await session.read(fingerprint({
      source: '/', path: '/blog?_rsc=AAAAAAAAAAAAAAAA', type: 'fetch', segment: '/_tree',
    }));
  })), /Outside grant/);
  await assert.rejects(grant(t), /Expired grant/);
  const cancelled = approve(owner, 'keyboard');
  await assert.rejects(observed(0, () => cancelled(t, undefined, AbortSignal.abort())), { name: 'AbortError' });
  await assert.rejects(cancelled(t), /Expired grant/);
});
