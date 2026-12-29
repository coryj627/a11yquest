// #384. This controller receives only public evidence. The host independently
// enforces the grant and returns a commitment, never its list of requirements.
import assert from 'node:assert/strict';
import { fingerprint } from './application-runtime.mjs';
import { routerKey } from './public-requirements.mjs';
import { decoder, imports, records, resolveImports } from './router-records.mjs';

const script = /^\/_next\/static\/chunks\/[\w-]+\.js$/;

// Follow the single children chain from record zero. A path-like string
// elsewhere in the payload cannot supply a route or an import.
export function routeRecord(body, path, page = false, articles, reusable = false) {
  assert(body.length && body.length <= 1024 ** 2);
  const parsed = records(decoder.decode(body), true, true);
  const root = parsed.rows.get('0');
  assert(typeof root.b === 'string' && /^[\w-]{1,128}$/.test(root.b));
  const parts = path === '/' ? [] : path.slice(1).split('/');
  assert(parts.length <= 2 && parts.every(part => /^[a-z-]+$/.test(part)));
  let node = root.t.t;
  assert.equal(node.s, '');
  const visited = new Set(['0']), segments = [], render = [];
  for (let i = 0; ; i++) {
    if (page) {
      assert(Array.isArray(node.d.r));
      render.push(node.d.r);
    } else assert(!Object.hasOwn(node, 'd'));
    if (i === parts.length + 1) {
      assert.equal(node.s, '__PAGE__');
      assert(!Object.hasOwn(node, 'c'));
      break;
    }
    const ref = typeof node.c === 'string' && /^\$Q([0-9a-f]{1,8})$/.exec(node.c);
    assert(ref && !visited.has(ref[1]));
    visited.add(ref[1]);
    const children = parsed.rows.get(ref[1]);
    assert(Array.isArray(children) && children.length === 1);
    const [branch] = children;
    assert(Array.isArray(branch) && branch.length === 2 && branch[0] === 'children');
    node = branch[1];
    if (i === parts.length) continue;
    const part = node.s;
    if (typeof part === 'string') {
      assert.equal(part, parts[i]);
      segments.push(part);
    } else {
      assert(i === parts.length - 1 && typeof part.n === 'string' && /^[a-z][a-z0-9_]{0,63}$/.test(part.n));
      assert.deepEqual(part, { n: part.n, t: 'd', k: parts[i], s: [] });
      segments.push('$d$' + part.n);
    }
  }
  const segment = '/' + [...segments, '__PAGE__'].join('/');
  if (!page) {
    assert(!parsed.entries.length && visited.size === parsed.rows.size);
    return { build: root.b, segment };
  }

  // Cross-check module imports against the actual rendered script records.
  // Ignore strings, hints and unrelated rows. Bound nested traversal too.
  const chunks = resolveImports(parsed).chunks;
  const declarations = new Set();
  let count = 0;
  while (render.length) {
    let item = render.pop();
    assert(++count <= 16384);
    // Only render children of this route can identify further links.
    // Traversal of element references shares the same work limit.
    if (articles && typeof item === 'string' && /^\$L[0-9a-f]{1,8}$/.test(item)) {
      const ref = parsed.rows.get(item.slice(2));
      if (Array.isArray(ref) && ref[0] === '$' && (reusable || ref[1] === 'article')) item = ref;
    }
    if (!Array.isArray(item)) continue;
    if (item[0] === '$') {
      if (articles && reusable && item[3]?.href === '/' &&
          (item[1] === 'a' || typeof item[1] === 'string' && /^\$L[0-9a-f]{1,8}$/.test(item[1]))) articles.add('/');
      if (articles && item[1] === 'article') {
        const headings = item[3].children.filter(child => child?.[0] === '$' && child[1] === 'h3');
        assert.equal(headings.length, 1);
        const link = headings[0][3].children;
        assert(link[0] === '$' && /^\$L[0-9a-f]{1,8}$/.test(link[1]));
        const prefix = (reusable ? path : '/blog') + '/';
        const href = link[3].href;
        assert(typeof href === 'string' && href === prefix + item[2] && !articles.has(href));
        articles.add(href);
      }
      if (item[1] === 'script') {
        const src = item[3].src;
        assert(typeof src === 'string' && script.test(src));
        declarations.add(src);
      } else render.push(item[3]?.children);
    } else {
      assert(render.length + item.length <= 16384);
      for (const value of item) render.push(value);
    }
  }
  return { build: root.b, segment, chunks, declarations };
}

// Derive keys from the link before tree dispatch, from its tree before page
// dispatch and from a verified page before any new script is released.
export function routerRequirements(start, pushes, documentKey, target) {
  const onward = target && new Set();
  // This instance starts as soon as the initial document has verified.
  assert.equal(start.base.get(documentKey), 'document');
  const keys = new Set(start.base.keys()), reads = new Set([documentKey]), pending = new Map();
  const stages = [], edges = [];
  const build = imports(pushes, true).rows.get('0').b;
  assert(typeof build === 'string' && /^[\w-]{1,128}$/.test(build));
  let stage;
  function add(key, entry) {
    if (entry) {
      assert(!keys.has(key));
      pending.set(key, entry);
    }
    keys.add(key);
    assert(keys.size <= 64);
  }
  function dependency(src) {
    assert(script.test(src));
    return fingerprint({ source: '/', path: src, type: 'script' });
  }
  function missingRoot() {
    return onward?.size === 0 && !start.links.has('/');
  }
  return {
    missingRoot,
    begin(paths, arrived, inputs, proof) {
      assert(!stage && stages.length === Number(arrived) && !pending.size);
      assert(paths.length && paths.length <= 64 && new Set(paths).size === paths.length);
      const source = arrived ? target ?? '/blog' : '/';
      if (proof !== undefined) {
        assert(arrived && missingRoot());
        assert.deepEqual(paths, ['/']);
        assert.match(proof, /^[a-f0-9]{64}$/);
        onward.add('/');
      }
      stage = { inputs, trees: paths.length, pages: 0, scripts: 0 };
      for (const path of paths) {
        const listed = arrived && onward ? onward.has(path) && (path === '/' || start.links.has(path)) : start.links.has(path);
        assert(listed && /^\/(?:[a-z-]+(?:\/[a-z-]+)?)?$/.test(path));
        add(routerKey(source, path, '/_tree'), { source, path });
      }
      stage.initial = fingerprint([...keys].sort());
      return keys;
    },
    beforeRead(key) {
      assert(keys.has(key) && !reads.has(key), 'Unpredicted or repeated read');
      reads.add(key);
    },
    accept(key, body) {
      assert(stage && reads.has(key) && pending.has(key));
      const { source, path, segment } = pending.get(key);
      const row = routeRecord(body, path, Boolean(segment), segment && path === target ? onward : undefined,
        Boolean(target));
      assert(row.build === build, 'Unrelated router response');
      pending.delete(key);
      if (!segment) {
        const next = routerKey(source, path, row.segment);
        add(next, { source, path, segment: row.segment });
        edges.push([key, next]);
        stage.pages++;
      } else {
        assert.equal(row.segment, segment);
        const imported = new Set([...row.chunks].map(dependency));
        const declared = new Set([...row.declarations].map(dependency));
        assert.deepEqual(imported.difference(new Set(start.base.keys())), declared.difference(new Set(start.base.keys())));
        for (const child of imported) {
          if (!keys.has(child)) stage.scripts++;
          add(child);
          edges.push([key, child]);
        }
      }
    },
    confirm(commitment) {
      assert(stage && !pending.size && stage.trees === stage.pages);
      assert.deepEqual(reads, keys);
      const predicted = fingerprint([...keys].sort());
      assert.equal(predicted, commitment, 'Independent requirements differ');
      stages.push({ ...stage, predicted, resources: keys.size, dependencies: fingerprint(edges.sort()) });
      stage = undefined;
    },
    finish() {
      assert(!stage && stages.length === 2);
      return stages;
    },
  };
}
