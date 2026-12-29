// #382 uses only startup and browser evidence. #384 separately tests
// incremental predictions from delivered router data. Neither grants reads.
import assert from 'node:assert/strict';
import { hash } from 'node:crypto';
import { fingerprint } from './application-runtime.mjs';
import { raster } from './first-party.mjs';
import { declarations } from './browser-declarations.mjs';

const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
const script = /^\/_next\/static\/chunks\/[\w-]+\.js$/;
const limit = 64;

export function initial(markup, target) {
  const base = new Map(), sources = new Set();
  function include(type, path, pattern) {
    assert(typeof path === 'string' && pattern.test(path), 'Unsupported declaration');
    const key = fingerprint({ source: '/', path, type });
    if (type === 'script' || type === 'stylesheet') sources.add(key);
    base.set(key, type);
    assert(base.size <= limit);
  }
  include('document', '/', /^\/$/);
  for (const path of markup.scripts) include('script', path, script);
  for (const path of markup.styles) include('stylesheet', path, /^\/_next\/static\/chunks\/[\w-]+\.css$/);
  for (const path of markup.fonts) include('font', path, /^\/_next\/static\/media\/[\w.-]+\.woff2$/);
  for (const path of markup.images) {
    include('image', path, target ? raster : /^\/_next\/image\?url=%2Fassets%2Fimages%2Fgallery%2F[a-z-]+\.png&w=1080&q=75$/);
  }
  // A preload by itself says nothing about execution. The real broker
  // still verifies the one expected external refusal independently.
  assert(markup.scripts.length && markup.links.length <= 256);
  return { base, sources, links: new Set(markup.links) };
}

// Reproduce the observed public client's prefetch key with Node's native
// digest. Never use a pending request to infer its own key.
export function routerRequest(source, path, segment) {
  const param = hash('sha256', ['1', segment, '0', source].join(','), 'base64url').slice(0, 16);
  return { source, path: path + '?_rsc=' + param, type: 'fetch', segment };
}

export function routerKey(source, path, segment) {
  return fingerprint(routerRequest(source, path, segment));
}

export function forecast(start, paths, source, tags = []) {
  assert(paths.length && paths.length <= limit && new Set(paths).size === paths.length);
  assert(source === '/' || source === '/blog');
  const keys = new Map(start.base);
  for (const path of tags) {
    assert(script.test(path));
    keys.set(fingerprint({ source: '/', path, type: 'script' }), 'script');
  }
  for (const path of paths) {
    assert(start.links.has(path) && /^\/(?:[a-z-]+(?:\/[a-z-]+)?)?$/.test(path));
    for (const segment of ['/_tree', (path === '/' ? '' : path) + '/__PAGE__']) {
      const key = routerKey(source, path, segment);
      keys.set(key, segment === '/_tree' ? 'tree' : 'page');
    }
  }
  assert(keys.size <= limit);
  return keys;
}

// Read only live, same-origin script elements from a separate JS world.
// During a hold this is corroboration, never an inventory of missing work.
async function tags(session) {
  const { frameTree: { frame } } = await session.send('Page.getFrameTree');
  const { executionContextId } = await session.send('Page.createIsolatedWorld', { frameId: frame.id });
  function inspect() {
    const nodes = [...document.querySelectorAll('script[src]:not([nomodule])')];
    if (nodes.length > 64) return null;
    return nodes.filter(node => node.src.startsWith(location.origin + '/')).map(node => {
      const url = new URL(node.src);
      return url.search || url.hash || url.pathname.length > 256 ? null : url.pathname;
    });
  }
  const { result, exceptionDetails } = await session.send('Runtime.callFunctionOn', {
    executionContextId, functionDeclaration: inspect.toString(), returnByValue: true,
  });
  assert(!exceptionDetails && Array.isArray(result.value) && result.value.every(path => script.test(path)));
  return result.value.sort();
}

export function score(proposal, required) {
  const expected = new Set(required);
  assert(expected.size === required.length && expected.size <= limit);
  const matched = {}, extra = {};
  for (const [key, type] of proposal) {
    const counts = expected.delete(key) ? matched : extra;
    counts[type] = (counts[type] ?? 0) + 1;
  }
  return { matched, extra, missing: expected.size, exact: !expected.size && !Object.keys(extra).length };
}

export function comparison(browser, mode, incremental = false, target) {
  if (incremental) assert.equal(mode, 'router');
  assert(['strict', 'compare', 'router'].includes(mode));
  const sources = new Map(), late = new Map(), stages = [];
  let start, html, header, home, cdp, previous, router, commitment;
  return {
    async document(body, key) {
      assert(!start);
      const parser = await browser.newPage({ offline: true, javaScriptEnabled: false,
        serviceWorkers: 'block', acceptDownloads: false });
      try {
        await parser.context().route('**/*', route => route.abort());
        const markup = await declarations(parser, body, mode === 'router' ? mode : true);
        start = initial(markup, target);
        html = text.decode(body);
        if (mode === 'router') {
          const { routerRequirements } = await import('./router-evidence.mjs');
          router = routerRequirements(start, markup.pushes, key, target);
        }
      } finally { await parser.close(); }
    },
    source(key, body) {
      if (start.sources.has(key)) sources.set(key, text.decode(body));
    },
    async beforeRead(key, request) {
      router?.beforeRead(key);
      if (request.type !== 'script' || start.base.has(key)) return;
      const { path } = request;
      assert(cdp && (router || stages.length === 1));
      const elements = await tags(cdp);
      const stem = path.split('/').at(-1).slice(0, -3);
      late.set(key, {
        element: elements.filter(candidate => candidate === path).length === 1,
        named: [html, ...sources.values()].some(source => source.includes(stem)),
      });
    },
    response(key, body) {
      router?.accept(key, body);
    },
    confirm(final) {
      if (incremental) assert.match(final, /^[a-f0-9]{64}$/);
      else assert.equal(final, undefined);
      router?.confirm(incremental ? final : commitment);
    },
    needsReturn(paths) {
      return router?.missingRoot() && paths.includes('/');
    },
    async predict(session, paths, arrived, proof) {
      assert(router || stages.length === Number(arrived));
      cdp = session;
      assert.equal(sources.size, start.sources.size, 'Missing public input');
      const scripts = [...sources].filter(([key]) => start.base.get(key) === 'script');
      assert(scripts.some(([, code]) => code.includes('computeCacheBustingSearchParam') &&
        code.includes('digest("SHA-256"') && code.includes('subarray(0,12)')), 'Unknown router');
      const elements = await tags(session);
      if (!arrived) header = new Set(paths);
      if (target) assert(header.has(target));
      else assert(header.isSubsetOf(new Set(paths)));
      const selected = arrived ? paths.filter(path => !header.has(path)) : paths;
      const inputs = fingerprint([html, [...sources].sort(), paths, elements]);
      if (router) {
        const keys = router.begin(selected, arrived, inputs, proof);
        return digest => {
          assert(typeof digest === 'string' && /^[a-f0-9]{64}$/.test(digest));
          if (incremental) assert.equal(digest, fingerprint([...keys].sort()), 'Initial requirements differ');
          else commitment = digest;
          return keys;
        };
      }
      const current = forecast(start, selected, arrived ? '/blog' : '/', elements);
      // The reference reports cumulative keys. Retain the original proposal
      // unchanged and score new router work separately at the destination.
      if (!arrived) home = current;
      const proposal = new Map([...home, ...current]);
      const fresh = new Map([...current].filter(([, type]) => type === 'page' || type === 'tree'));
      const predicted = fingerprint([...proposal].sort());
      // Comparison with the reference happens only after the digest is fixed.
      return required => {
        const result = score(proposal, required);
        const additional = arrived ? score(fresh, required.filter(key => !previous.has(key))) : undefined;
        previous = new Set(required);
        stages.push({ inputs, predicted, ...result, additional });
        if (mode === 'strict' && !result.exact) throw Error('Insufficient public evidence');
      };
    },
    finish() {
      const results = router ? router.finish() : stages;
      assert.equal(results.length, 2);
      const held = [...late.values()];
      return { stages: results, held: held.length, tagged: held.filter(row => row.element).length,
        named: held.filter(row => row.named).length };
    },
  };
}
