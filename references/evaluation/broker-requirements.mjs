// Only the trusted host reads the deployment. A link observation selects
// existing keys. It cannot contribute a path, a query or a request header.
import assert from 'node:assert/strict';
import { lstatSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fingerprint } from './application-runtime.mjs';
import { digest } from './deployed-assets.mjs';
import { segmentChunks } from './dependency-records.mjs';

export function requirements(build, parse, document, arrival, resources) {
  const home = parse(document.toString()), blog = parse(arrival.toString());
  const base = new Set(), groups = new Map();
  function declared(type, path) {
    const key = fingerprint({ source: '/', path, type });
    assert(resources.has(key), 'Undeclared resource');
    base.add(key);
  }
  declared('document', '/');
  assert(!home.querySelector('base') && !blog.querySelector('base'));
  for (const node of home.querySelectorAll('script[src]')) {
    if (!node.hasAttribute('nomodule')) declared('script', node.getAttribute('src'));
  }
  for (const node of home.querySelectorAll('link[href]')) {
    const path = node.getAttribute('href');
    if (node.getAttribute('rel') === 'stylesheet') declared('stylesheet', path);
    if (node.getAttribute('rel') === 'preload' && node.getAttribute('as') === 'font') declared('font', path);
  }
  for (const node of home.querySelectorAll('img')) {
    // One fixed density on this build. Refuse an unknown responsive variant.
    const variants = node.getAttribute('srcset').split(',').map(item => item.trim().split(/\s+/));
    const selected = variants.filter(([, density]) => density === '1x');
    assert(selected.length === 1 && selected[0].length === 2 && !node.hasAttribute('sizes'));
    declared('image', selected[0][0]);
  }

  // Each permitted route has a tree and page read. Include the scripts
  // referenced by that page's deployment record, even if never requested.
  let bytes = 0;
  for (const [key, entry] of resources) {
    const { type, path, segment } = entry.request;
    if (type !== 'fetch') continue;
    const route = path.split('?')[0];
    const link = fingerprint(route);
    if (!groups.has(link)) groups.set(link, new Set());
    const keys = groups.get(link);
    keys.add(key);
    const file = join(build, 'server/app', (route === '/' ? 'index' : route.slice(1)) + '.segments', segment + '.segment.rsc');
    const info = lstatSync(file);
    bytes += info.size;
    assert(info.isFile() && info.size <= 1024 ** 2 && bytes <= 12 * 1024 ** 2);
    const body = readFileSync(file);
    assert.equal(body.length, info.size);
    entry.pin = digest(body);
    if (segment === '/_tree') continue;
    for (const chunk of segmentChunks(body)) {
      const script = fingerprint({ source: '/', path: chunk, type: 'script' });
      assert(resources.has(script), 'Unlisted import');
      keys.add(script);
    }
  }
  function links(page, selector) {
    return new Set(page.querySelectorAll(selector).map(node => node.getAttribute('href'))
      .filter(path => path.startsWith('/')).map(fingerprint));
  }
  const header = links(home, 'header a[href]');
  assert(header.size && header.has(fingerprint('/blog')) && header.isSubsetOf(new Set(groups.keys())));
  assert.deepEqual(links(blog, 'header a[href]'), header);
  const articles = links(blog, 'main a[href]');
  assert(articles.size && articles.isSubsetOf(new Set(groups.keys())) && articles.isDisjointFrom(header));
  const binding = fingerprint([[...base].sort(), [...header].sort(), [...articles].sort(),
    [...groups].map(([link, keys]) => [link, [...keys].sort()]).sort()]);
  return { base, header, articles, groups, binding };
}

// #384. The host enforces predecessor receipts using its own deployment
// groups. This graph and the expected keys never travel to the controller.
export function prerequisites(policy, resources) {
  const parents = new Map();
  for (const group of policy.groups.values()) {
    const keys = [...group];
    const trees = keys.filter(key => resources.get(key).request.segment === '/_tree');
    const pages = keys.filter(key => {
      const { segment } = resources.get(key).request;
      return segment && segment.endsWith('/__PAGE__');
    });
    assert(trees.length === 1 && pages.length === 1);
    parents.set(pages[0], new Set(trees));
    for (const key of keys) {
      if (policy.base.has(key) || resources.get(key).request.type !== 'script') continue;
      if (!parents.has(key)) parents.set(key, new Set());
      parents.get(key).add(pages[0]);
    }
  }
  return parents;
}

// Retain the first stage's receipts even when the activated page link
// unmounts. All declared header links must remain visible.
export function stageKeys(policy, links, arrived) {
  const { header, articles, groups, base } = policy;
  assert(Array.isArray(links) && links.length <= groups.size);
  const visible = new Set(links);
  const retained = arrived ? policy.persistent ?? header : header;
  assert(visible.size === links.length && retained.isSubsetOf(visible));
  const extra = visible.difference(header);
  assert(arrived ? extra.size && extra.isSubsetOf(articles) : !extra.size, 'Unsupported link set');
  const keys = new Set(base);
  for (const link of visible.union(header)) for (const key of groups.get(link)) keys.add(key);
  return keys;
}
