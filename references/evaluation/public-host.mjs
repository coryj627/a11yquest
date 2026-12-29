// #386. Evaluation only. Reconstruct permitted reads without deployment
// inputs. A match is evidence of consistency, never permission to execute.
import assert from 'node:assert/strict';
import { hash } from 'node:crypto';
import { unsafeGuestAction } from '../../skills/a11yquest-playwright/scripts/interactive.mjs';
import { fingerprint } from './application-runtime.mjs';
import { stageKeys } from './broker-requirements.mjs';
import { declarations } from './browser-declarations.mjs';
import { firstPartyTask, imageName, initialRoutes, pageSegment, raster, routeAllowed } from './first-party.mjs';
import { broker } from './on-demand-broker.mjs';
import { externalHint } from './comparison-host.mjs';
import { routerRequest } from './public-requirements.mjs';
import { routeRecord } from './router-evidence.mjs';
import { imports } from './router-records.mjs';
import { witnessReturn } from './return-witness.mjs';

// Operator policy for this loopback application only. No URL, filename,
// query or HTTP field comes from an intercepted request or exported ZIP.
const routes = new Set(['/', '/blog', '/stats', '/outreach', '/shop']);
const script = /^\/_next\/static\/chunks\/[\w-]{13}\.js$/;
const startup = /^\/_next\/static\/chunks\/(?:turbopack-)?[\w-]{13}\.js$/;
const style = /^\/_next\/static\/chunks\/[\w-]{13}\.css$/;
const font = /^\/_next\/static\/media\/[\w-]{18}\.p\.[\w-]{13}\.woff2$/;
const image = /^\/_next\/image\?url=%2Fassets%2Fimages%2Fgallery%2F(city-deluge|supercell-plains|mountain-lightning)\.png&w=1080&q=75$/;
const article = /^\/blog\/[a-z]+(?:-[a-z]+)*$/;
const keyOfScript = path => fingerprint({ source: '/', path, type: 'script' });

export function publicHost(parser, read, previous, signal = new AbortController().signal, requested, clientReturn) {
  const task = requested === undefined ? undefined : firstPartyTask(requested);
  const resources = new Map(), groups = new Map(), parents = new Map();
  const base = new Set(), header = new Set(), articles = new Set(), listed = new Set();
  let build, links, external, arrived = false;
  const target = task?.path ?? '/blog';
  const persistent = new Set();
  const root = fingerprint('/');
  const files = new Map();
  let checkpoint, confirmed, checking = false, initialRoot = false;
  function allow(request, headers = {}, disposition) {
    const key = fingerprint(request);
    if (!resources.has(key)) {
      assert(resources.size < 64);
      resources.set(key, { request, headers, disposition });
    }
    return key;
  }
  function asset(path, type, pattern) {
    assert(typeof path === 'string' && pattern.test(path), 'Outside asset policy');
    const name = type === 'image' && (task ? imageName(path) : image.exec(path)[1]);
    return allow({ source: '/', path, type }, name ? { accept: 'image/webp' } : {},
      name ? 'attachment; filename="' + name + '.webp"' : undefined);
  }
  function fetchKey(source, path, segment) {
    return allow(routerRequest(source, path, segment), {
      rsc: '1', 'next-router-prefetch': '1', 'next-router-segment-prefetch': segment, 'next-url': source,
    });
  }
  function group(path, set) {
    const id = fingerprint(path);
    assert(!groups.has(id));
    set.add(id);
    groups.set(id, new Set([fetchKey(set === header ? '/' : target, path, '/_tree')]));
  }

  const document = allow({ source: '/', path: '/', type: 'document' });
  base.add(document);
  async function start(body) {
    const markup = await declarations(parser, body, 'host');
    assert(markup.links.length <= 256 && markup.scripts.length && (task || markup.styles.length));
    if (task) {
      const initial = initialRoutes(markup, task);
      initialRoot = markup.links.includes('/');
      for (const path of initial) group(path, header);
      const hints = markup.preloads.filter(path => path.startsWith('https://'));
      assert(hints.length <= 1);
      external = hints.length ? hash('sha256', hints[0]) : null;
      for (const path of markup.header) persistent.add(fingerprint(path));
    } else {
      external = externalHint(body);
      assert.deepEqual(new Set(markup.header), routes);
      for (const path of routes) group(path, header);
    }
    build = imports(markup.pushes, true).rows.get('0').b;
    assert(typeof build === 'string' && /^[\w-]{1,128}$/.test(build));
    for (const path of markup.scripts) base.add(asset(path, 'script', startup));
    for (const path of markup.styles) base.add(asset(path, 'stylesheet', style));
    for (const path of markup.fonts) base.add(asset(path, 'font', font));
    for (const path of markup.images) base.add(asset(path, 'image', task ? raster : image));
    for (const path of markup.links) {
      if (!path.startsWith(target + '/')) continue;
      assert(task ? routeAllowed(path, target) : path.length <= 160 && article.test(path) && !unsafeGuestAction(path),
        'Outside article policy');
      listed.add(path);
    }
    if (!task) assert(listed.size);
  }

  function discover(key, request, body, required) {
    if (request.type === 'document') return start(body);
    if (request.type !== 'fetch') return;
    const path = request.path.split('?')[0];
    const groupKeys = groups.get(fingerprint(path));
    assert(groupKeys.has(key));
    const page = request.segment !== '/_tree';
    const destinations = page && path === target ? new Set() : undefined;
    const record = routeRecord(body, path, page, destinations, Boolean(task));
    assert.equal(record.build, build);
    const stem = request.source === '/blog' ? '/blog/$d$slug' : path === '/' ? '' : path;
    assert.equal(record.segment, task ? pageSegment(request.source, path) : stem + '/__PAGE__');
    function child(id) {
      if (!parents.has(id)) parents.set(id, new Set());
      parents.get(id).add(key);
      groupKeys.add(id);
      required.add(id);
    }
    if (!page) return child(fetchKey(request.source, path, record.segment));
    assert.equal(request.segment, record.segment);
    if (destinations) {
      if (task && destinations.has('/')) {
        if (header.has(fingerprint('/'))) destinations.delete('/');
        else listed.add('/');
      }
      assert.deepEqual(destinations, listed);
      for (const next of destinations) group(next, articles);
    }
    for (const path of record.declarations.union(record.chunks)) {
      if (base.has(keyOfScript(path))) continue;
      assert(request.source === '/' && record.declarations.has(path) && record.chunks.has(path),
        'Uncorroborated script');
      child(asset(path, 'script', script));
    }
  }

  const policy = { base, header, articles, groups, parents, discover, target, persistent: task && persistent };
  const session = broker(resources, read, previous, signal, policy);
  function required() {
    return links ? stageKeys(policy, links, arrived) : new Set(base);
  }
  return {
    ...session, document, required,
    get external() { return external; },
    async read(key) {
      const response = await session.read(key);
      if (clientReturn && !arrived && !initialRoot && !groups.has(root)) files.set(key, structuredClone(response));
      return response;
    },
    async verifyReturn(visible, proof) {
      try {
        assert(task && clientReturn && arrived && !links && !checking && !confirmed);
        checking = true;
        assert(!initialRoot && !persistent.size && !articles.size && !groups.has(root) && files.size);
        assert.deepEqual(visible, [root]);
        assert(typeof proof === 'string' && /^[a-f0-9]{64}$/.test(proof));
        if (previous) assert.equal(proof, previous.returnLink);
        const observed = await witnessReturn(files, checkpoint, { ...clientReturn, task, external });
        assert.equal(observed, proof, 'Independent return evidence differs');
        // Reconstruct just the already visited root tree, never a path
        // supplied by the browser. Normal stage and parent checks follow.
        group('/', articles);
        confirmed = observed;
      } catch (error) {
        session.cancel();
        throw error;
      } finally { files.clear(); }
    },
    finish() {
      const record = session.finish();
      if (previous) assert.equal(confirmed, previous.returnLink);
      return confirmed ? { ...record, returnLink: confirmed } : record;
    },
    predict(visible) {
      session.predict(visible);
      links = [...visible];
    },
    arrive() {
      if (files.size) checkpoint = session.checkpoint();
      session.arrive();
      arrived = true;
      links = undefined;
    },
  };
}
