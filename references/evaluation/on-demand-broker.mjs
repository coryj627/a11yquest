// Operator side of the experiment. No address, path, query, header or
// credential supplied by a browser or ZIP is interpolated into a host read.
import assert from 'node:assert/strict';
import { lstatSync, readFileSync, readdirSync } from 'node:fs';
import { get } from 'node:http';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fingerprint } from './application-runtime.mjs';
import { receipt } from './on-demand-guest.mjs';
import { comparisonPlan, validate } from './comparison-browser.mjs';
import { externalHint, responseHeaders, withSite } from './comparison-host.mjs';
import { prerequisites, requirements, stageKeys } from './broker-requirements.mjs';
import { digest, inventory } from './deployed-assets.mjs';

const MiB = 1024 ** 2;
const deployments = new WeakMap();

// The owner provides deployment integrity information, not a page recording.
// Use the installed framework to derive the same router parameters as the
// application. No request can supply a new cache key or change a segment.
export async function deployment(build, height = 800, study) {
  assert(study === undefined || ['strict', 'compare', 'router'].includes(study));
  assert(Number.isInteger(height) && height >= 480 && height <= 1200);
  const { document, arrival, files, binding } = inventory(build, { destination: '/blog' });
  const fromBuild = createRequire(join(dirname(build), 'package.json'));
  const { computeCacheBustingSearchParam } = fromBuild('next/dist/shared/lib/router/utils/cache-busting-search-param');
  const resources = new Map();
  function allow(request, headers = {}, pin, disposition) {
    const key = fingerprint(request);
    assert(!resources.has(key) && resources.size < 64);
    resources.set(key, { request, headers, pin, disposition });
  }
  allow({ source: '/', path: '/', type: 'document' }, {}, digest(document));
  for (const [path, pin] of files) {
    allow({ source: '/', path, type: path.endsWith('.js') ? 'script' : 'stylesheet' }, {}, pin);
  }
  const fonts = join(build, 'static/media');
  assert(lstatSync(fonts).isDirectory());
  for (const file of readdirSync(fonts, { withFileTypes: true })) {
    if (!/^[\w.-]+\.woff2$/.test(file.name)) continue;
    const path = join(fonts, file.name);
    assert(file.isFile() && lstatSync(path).size <= 2 * MiB);
    allow({ source: '/', path: '/_next/static/media/' + file.name, type: 'font' }, {}, digest(readFileSync(path)));
  }
  for (const image of ['city-deluge', 'supercell-plains', 'mountain-lightning']) {
    const query = new URLSearchParams({ url: '/assets/images/gallery/' + image + '.png', w: '1080', q: '75' });
    allow({ source: '/', path: '/_next/image?' + query, type: 'image' }, { accept: 'image/webp' }, undefined,
      'attachment; filename="' + image + '.webp"');
  }

  const articles = readdirSync(join(build, 'server/app/blog'), { withFileTypes: true })
    .filter(entry => entry.isFile() && /^[a-z-]+\.html$/.test(entry.name))
    .map(entry => '/blog/' + entry.name.slice(0, -5));
  for (const path of ['/', '/blog', '/outreach', '/shop', '/stats', ...articles]) {
    const source = path.startsWith('/blog/') ? '/blog' : '/';
    const page = source === '/blog' ? '/blog/$d$slug' : path === '/' ? '' : path;
    for (const segment of ['/_tree', page + '/__PAGE__']) {
      const param = await computeCacheBustingSearchParam('1', segment, undefined, source);
      assert(/^[\w-]{16}$/.test(param));
      allow({ source, path: path + '?_rsc=' + param, type: 'fetch', segment }, {
        rsc: '1', 'next-router-prefetch': '1', 'next-router-segment-prefetch': segment, 'next-url': source,
      });
    }
  }
  const { parse } = fromBuild('next/dist/compiled/node-html-parser');
  const policy = requirements(build, parse, document, arrival, resources);
  if (study === 'router') policy.parents = prerequisites(policy, resources);
  const members = [...resources].map(([key, { headers, pin, disposition }]) =>
    [key, fingerprint([headers, pin, disposition])]).sort();
  const scope = Object.freeze({ binding, height, external: externalHint(document),
    policy: fingerprint(members), requirements: policy.binding, ...(study && { study }) });
  const owner = Object.freeze({ count: resources.size, scope });
  deployments.set(owner, { resources, build, policy });
  return owner;
}

// Dedicated socket to the child server. Native HTTP does not follow redirects.
// Stream into a bounded buffer before giving Chromium any bytes.
export function localRead(port, entry, signal, reserve) {
  const { request, headers } = entry;
  return new Promise((resolve, reject) => {
    const req = get({
      hostname: '127.0.0.1', family: 4, port, path: request.path,
      agent: false, signal, headers, maxHeaderSize: 16384,
    });
    req.once('error', reject);
    req.once('information', () => req.destroy(Error('Unexpected informational response')));
    req.once('upgrade', (_, socket) => { socket.destroy(); reject(Error('Upgrade')); });
    req.once('response', async response => {
      try {
        const fields = response.headersDistinct;
        assert(response.statusCode === 200 && response.socket.remoteAddress === '127.0.0.1' &&
          response.socket.remotePort === port && !fields.location && !fields['set-cookie'] &&
          !fields['content-encoding'] && !fields.upgrade && !fields.trailer && !fields.refresh &&
          !fields['clear-site-data'] && !fields['www-authenticate'], 'Response refused');
        // This build emits an exact attachment name for each optimized
        // image. No document or executable resource can use that exception.
        assert(response.headers['content-disposition'] === entry.disposition, 'Disposition refused');
        for (const [name, values] of Object.entries(fields)) {
          assert(values.length === 1 || (name === 'x-nextjs-prerender' && values.join(',') === '1,1'), 'Duplicate header');
        }
        const mime = response.headers['content-type'];
        if (entry.svgImage === true) {
          assert(request.type === 'image' && request.path.endsWith('.svg') && mime === 'image/svg+xml' &&
            response.headers['x-content-type-options'] === 'nosniff', 'Media refused');
        } else assert(/^[\w-]+\/[\w-]+(?:; charset=utf-8)?$/i.test(mime ?? ''), 'Media refused');
        const declared = fields['content-length']?.[0];
        if (declared) assert(Number(declared) <= 2 * MiB, 'Response limit');
        const parts = [];
        let length = 0;
        for await (const chunk of response) {
          length += chunk.length;
          assert(length <= 2 * MiB, 'Response limit');
          reserve(chunk.length);
          parts.push(chunk);
        }
        assert(response.complete && !Object.keys(response.trailers).length);
        const body = Buffer.concat(parts);
        resolve({ headers: responseHeaders(response.headers), data: body.toString('base64') });
      } catch (error) {
        response.destroy();
        reject(error);
      }
    });
  });
}

// A synchronous reservation prevents concurrent duplicate or over-budget
// reads. Any refusal cancels the other HTTP requests for this visit.
export function broker(resources, load, expected, signal, policy) {
  const controller = new AbortController();
  const active = AbortSignal.any([controller.signal, signal, AbortSignal.timeout(30000)]);
  const prior = expected && new Map(expected.receipts);
  const used = new Set(), receipts = new Map();
  const cancel = () => controller.abort();
  const stages = [];
  let bytes = 0, arrived = false, required = policy.base, predicted = false;
  const stats = { reads: 0, verified: 0, peak: 0, bytes: 0 };
  function require(condition) {
    if (!condition) { cancel(); throw Error('Outside grant'); }
    active.throwIfAborted();
  }
  function reserve(size) {
    bytes += size;
    require(bytes <= 12 * MiB);
    stats.bytes = bytes;
  }
  return {
    stats, cancel,
    predict(links) {
      try {
        require(!predicted && receipts.size > 0);
        const keys = stageKeys(policy, links, arrived);
        require(required.isSubsetOf(keys) && keys.isSubsetOf(new Set(resources.keys())));
        if (prior) {
          assert.deepEqual(links, expected.stages[stages.length]);
          require(keys.isSubsetOf(new Set(prior.keys())));
        }
        required = keys;
        stages.push([...links]);
        predicted = true;
        const sorted = [...keys].sort();
        return policy.parents ? fingerprint(sorted) : sorted;
      } catch (error) {
        cancel();
        throw error;
      }
    },
    // The untrusted first visit has no deployment commitment. Expose
    // fingerprints only once every independently derived read has settled.
    checkpoint() {
      require(predicted && used.size === receipts.size && receipts.size === required.size &&
        required.isSubsetOf(new Set(receipts.keys())));
      return { required: fingerprint([...required].sort()), receipts: fingerprint([...receipts].sort()) };
    },
    arrive() {
      require(!arrived && predicted && receipts.size === required.size && used.size === receipts.size);
      arrived = true;
      predicted = false;
    },
    async read(key) {
      const entry = resources.get(key);
      require(entry && !used.has(key) && (!prior || prior.has(key)));
      require(entry.request.source === (arrived ? policy.target ?? '/blog' : '/') && required.has(key));
      require(entry.request.type === 'document' ? !used.size : receipts.size > 0);
      if (policy.parents && !policy.base.has(key) && entry.request.segment !== '/_tree') {
        const parents = policy.parents.get(key);
        require(parents && [...parents].some(parent => receipts.has(parent)));
      }
      used.add(key);
      stats.reads++;
      stats.peak = Math.max(stats.peak, used.size - receipts.size);
      try {
        const response = await load(entry, active, reserve);
        active.throwIfAborted();
        const body = validate({ ...response, request: entry.request });
        if (entry.pin) assert(digest(body) === entry.pin, 'Deployment changed');
        const pin = receipt(key, response.headers, body);
        if (prior) assert(prior.get(key) === pin, 'Response changed');
        // Only the public host experiment learns new requirements here.
        // A parsed child still needs this parent's completed receipt.
        if (policy.discover) {
          await policy.discover(key, entry.request, body, required);
          active.throwIfAborted();
        }
        receipts.set(key, pin);
        stats.verified++;
        return response;
      } catch (error) {
        cancel();
        throw error;
      }
    },
    finish() {
      require(arrived && predicted && used.size === receipts.size && required.isSubsetOf(new Set(receipts.keys())));
      const record = [...receipts].sort();
      cancel();
      if (prior) assert.deepEqual(record, expected.receipts);
      return { receipts: record, stages };
    },
  };
}

// Share the same one-use lifetime with the pinned replay experiment.
export function oneVisit() {
  const deadline = Date.now() + 300000;
  let spent = false;
  return () => {
    assert(!spent && Date.now() < deadline, 'Expired grant');
    spent = true;
  };
}

// Only the operator can create and spend a grant. Approval is separate for
// each input method and each replay, including failed or cancelled visits.
export function approve(owner, input, previous) {
  const { resources, build, policy } = deployments.get(owner);
  const plan = comparisonPlan(owner.scope, input);
  if (previous !== undefined) {
    previous = structuredClone(previous);
    assert.deepEqual(plan, previous.plan);
    assert.deepEqual(owner.scope, previous.scope);
    assert(/^[a-f0-9]{64}$/.test(previous.observation));
    const pins = new Map(previous.receipts);
    assert(previous.stages.length === 2 && pins.size === previous.receipts.length);
    const home = stageKeys(policy, previous.stages[0], false);
    const complete = stageKeys(policy, previous.stages[1], true);
    assert(home.isSubsetOf(complete));
    assert.deepEqual(new Set(pins.keys()), complete);
    for (const [key, pin] of pins) assert(resources.has(key) && /^[a-f0-9]{64}$/.test(pin));
  }
  const spend = oneVisit();
  return async (t, run, signal = new AbortController().signal) => {
    spend();
    signal.throwIfAborted();
    return withSite(t, build, async (origin, child) => {
      const port = Number(new URL(origin).port);
      const session = broker(resources, (entry, active, reserve) =>
        localRead(port, entry, active, reserve), previous, signal, policy);
      const interrupted = () => session.cancel();
      child.once('exit', interrupted);
      try {
        signal.throwIfAborted();
        const observation = await run(session, structuredClone(plan));
        assert(typeof observation === 'string' && /^[a-f0-9]{64}$/.test(observation));
        const result = { plan, scope: owner.scope, ...session.finish(), observation };
        if (previous) assert.deepEqual(result, previous);
        return result;
      } finally {
        session.cancel();
        child.off('exit', interrupted);
      }
    });
  };
}
