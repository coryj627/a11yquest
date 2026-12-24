// #229. Read an operator's existing Next.js output, never load it as code.
// Predictions and observations meet only after a visit. Neither drives a route.
import assert from 'node:assert/strict';
import { hash } from 'node:crypto';
import { lstatSync, readFileSync, readdirSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';

export const digest = bytes => hash('sha256', bytes);
const chunk = /^\/_next\/static\/chunks\/[a-zA-Z0-9_-]+\.(?:js|css)$/;

function folder(root) {
  assert(isAbsolute(root));
  const directory = path => assert(lstatSync(join(root, path)).isDirectory());
  let total = 0;
  function read(name, limit) {
    const path = join(root, name);
    const stat = lstatSync(path);
    assert(stat.isFile() && stat.size > 0 && stat.size <= limit);
    total += stat.size;
    assert(total <= 12 * 1024 ** 2);
    const bytes = readFileSync(path);
    assert.equal(bytes.length, stat.size);
    return bytes;
  }
  function assets(keepChunks, prefix = '') {
    directory(prefix + 'static');
    directory(prefix + 'static/chunks');
    const names = readdirSync(join(root, prefix + 'static/chunks')).sort();
    assert(names.length <= 64);
    const files = new Map();
    const chunks = keepChunks ? new Map() : undefined;
    for (const name of names) {
      const path = '/_next/static/chunks/' + name;
      assert(chunk.test(path));
      const bytes = read(prefix + 'static/chunks/' + name, 2 * 1024 ** 2);
      chunks?.set(path, bytes);
      files.set(path, digest(bytes));
    }
    return { files, chunks };
  }
  return { directory, read, assets };
}

// #251. Only the two response bodies and the public static directory.
// No server files, build metadata, or fallback to an application checkout.
export function publicResponses(root, { destination, keepChunks = false }) {
  assert(typeof destination === 'string' && /^\/[a-z]{1,31}$/.test(destination) && destination !== '/index');
  const { directory, read, assets } = folder(root);
  directory('.');
  directory('_next');
  const document = read('index.html', 1024 ** 2);
  const arrival = read(destination.slice(1) + '.html', 1024 ** 2);
  const { files, chunks } = assets(keepChunks, '_next/');
  const binding = digest(JSON.stringify([digest(document), destination, digest(arrival), [...files]]));
  return { document, arrival, files, chunks, roots: [], binding };
}

export function inventory(root, { keepChunks = false, destination, references = false } = {}) {
  const { directory, read, assets } = folder(root);
  for (const part of ['server', 'server/app', 'server/app/page']) directory(part);
  const id = read('BUILD_ID', 128).toString();
  assert(/^[a-zA-Z0-9_-]+$/.test(id));
  const document = read('server/app/index.html', 1024 ** 2);
  assert(document.includes(id));
  let arrival;
  if (destination !== undefined) {
    assert(typeof destination === 'string' && /^\/[a-z]{1,31}$/.test(destination) && destination !== '/index');
    arrival = read('server/app' + destination + '.html', 1024 ** 2);
    assert(arrival.includes(id));
  }
  const data = read('server/app/page/build-manifest.json', 65536);
  const { rootMainFiles, pagesChunkGroupBootstrapParams } = JSON.parse(data);
  assert(Array.isArray(rootMainFiles) && rootMainFiles.length > 0);
  assert.deepEqual(Object.keys(pagesChunkGroupBootstrapParams), ['/page']);
  const others = pagesChunkGroupBootstrapParams['/page'].otherChunks;
  assert(Array.isArray(others) && others.every(name => rootMainFiles.includes(name)));
  const { files, chunks } = assets(keepChunks);
  const roots = rootMainFiles.map(name => {
    const path = '/_next/' + name;
    assert(typeof name === 'string' && path.endsWith('.js') && files.has(path));
    return path;
  });
  assert.equal(new Set(roots).size, roots.length);
  const inputs = [id, digest(data), digest(document), [...files]];
  if (arrival) inputs.push(destination, digest(arrival));
  let manifests;
  if (references) {
    assert(arrival);
    directory('server/app' + destination);
    manifests = ['', destination].map(route => read('server/app' + route + '/page_client-reference-manifest.js', 65536));
    inputs.push(...manifests.map(digest));
  }
  const binding = digest(JSON.stringify(inputs));
  return { id, document, roots, files, binding, ...(references && { manifests }), ...(keepChunks && { chunks }), ...(arrival && { arrival }) };
}

// Only declared first-party files already in the bounded local inventory.
export function assetResponses(build, { scripts, styles }) {
  const decoder = new TextDecoder('utf-8', { fatal: true });
  const assets = {};
  for (const path of [...styles, ...scripts]) {
    const type = (path.endsWith('.js') ? 'text/javascript' : 'text/css') + '; charset=utf-8';
    const body = decoder.decode(build.chunks.get(path));
    assert.equal(digest(body), build.files.get(path));
    assets[path] = { body, headers: { 'content-type': type, 'content-disposition': 'inline' },
      fields: { 'content-type': [type], 'content-disposition': ['inline'] } };
  }
  return assets;
}

// Only the observed build layout. Do not fetch arbitrary URLs, inspect the
// hydrated DOM, execute inline code or interpret the JS client manifest.
export async function declarations(parser, bytes) {
  const html = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  return parser.evaluate(markup => {
    const template = document.createElement('template');
    template.innerHTML = markup;
    const root = template.content;
    if (root.querySelector('base')) throw Error('Unsupported base');
    const scripts = [...root.querySelectorAll('script[src]:not([nomodule])')]
      .filter(el => el instanceof HTMLScriptElement && !el.closest('noscript') &&
        ['', 'module', 'text/javascript', 'application/javascript'].includes(el.type))
      .map(el => el.getAttribute('src'));
    const styles = [...root.querySelectorAll('link[rel="stylesheet" i][href]:not([disabled])')]
      .filter(el => !el.closest('noscript')).map(el => el.getAttribute('href'));
    const preloads = [...root.querySelectorAll('link[rel~="preload" i][as="script" i][href]')]
      .filter(el => !el.closest('noscript')).map(el => el.getAttribute('href'));
    return { scripts, styles, preloads };
  }, html);
}

export function predict(build, { scripts, styles, preloads }) {
  assert(scripts.length > 0 && scripts.every(path => path.endsWith('.js')));
  assert(styles.every(path => path.endsWith('.css')));
  const sources = { roots: build.roots, scripts, styles };
  for (const paths of Object.values(sources)) {
    assert(paths.every(path => build.files.has(path)));
    assert.equal(new Set(paths).size, paths.length);
  }
  return { ...sources, preloads, binding: digest(JSON.stringify([build.binding, sources, preloads])) };
}

// Compare full request addresses, including queries. A path-only hit or a
// refusal never counts as byte evidence. Keep repeated attempts visible.
export function score(build, prediction, rows, origin) {
  const result = {};
  for (const [label, paths] of Object.entries({
    roots: prediction.roots, scripts: prediction.scripts, styles: prediction.styles,
    directory: [...build.files.keys()],
  })) {
    const candidates = new Map(paths.map(path => [origin + path, build.files.get(path)]));
    const requests = rows.filter(row => label === 'directory' ||
      row.kind === (label === 'styles' ? 'stylesheet' : 'script'));
    const matched = requests.filter(row => candidates.has(row.url));
    const exact = matched.filter(row => row.body && row.body === candidates.get(row.url)).length;
    const changed = matched.filter(row => row.body && row.body !== candidates.get(row.url)).length;
    result[label] = { candidates: paths.length, attempts: requests.length,
      missing: requests.length - matched.length, unused: paths.length - new Set(matched.map(row => row.url)).size,
      exact, changed, unmeasured: matched.length - exact - changed };
  }
  // A resource hint can explain a request without identifying an executable
  // script. Never use the hint to open a file or authorize a read.
  result.preloadOnly = rows.filter(row => row.kind === 'script' &&
    !prediction.scripts.some(path => origin + path === row.url) &&
    prediction.preloads.some(path => URL.parse(path, origin)?.href === row.url)).length;
  return result;
}

// Compare multisets, independent of response scheduling. Preserve duplicates,
// failures and body changes even if the aggregate coverage stayed the same.
// Two missing reads of a successful response cannot establish a match.
export function replayRecord({ rows, document, counts, verified }) {
  assert(verified && document?.length && rows.some(row => row.body));
  assert(rows.every(row => row.status !== 200 || row.body));
  const requests = rows.map(({ kind, url, status, body }) => JSON.stringify([kind, url, status, body]));
  return { observation: digest(JSON.stringify(requests.sort())), document: digest(document),
    blocked: counts.blockedRequests, refused: counts.refused };
}
