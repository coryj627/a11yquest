// #227. Only trusted, local fixture builds. Never point either compiler at a
// project supplied by a page. The discovery functions consume data in memory.
import assert from 'node:assert/strict';
import { hash } from 'node:crypto';
import { readdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { isAbsolute, join } from 'node:path';
import { promisify } from 'node:util';
import { temporary } from '../playwright/zip.mjs';

assert(isAbsolute(process.env.A11YQUEST_BUILD_TOOLS));
const dir = realpathSync(process.env.A11YQUEST_BUILD_TOOLS);
const tools = createRequire(join(dir, 'package.json'));
for (const [name, version] of Object.entries({ vite: '7.3.6', webpack: '5.109.2', 'es-module-lexer': '2.3.1' })) {
  const base = join(dir, 'node_modules', name);
  assert(tools.resolve(name).startsWith(base + '/'));
  assert.equal(JSON.parse(readFileSync(join(base, 'package.json'))).version, version);
}
const lexer = tools('es-module-lexer');
await lexer.init;

// Both builds have a second, unrelated entry. The runtime-only branch
// requests that entry through a script element. It must never be delivered.
export async function buildFixture(t, format, ui) {
  const root = realpathSync(temporary(t));
  const out = join(root, 'dist');
  writeFileSync(join(root, 'storage.js'), `
    if (localStorage.length || sessionStorage.length || document.cookie) throw Error("prior guest");
    localStorage.seen = sessionStorage.seen = "yes";
    document.cookie = "seen=yes; Secure; SameSite=Strict";
  `);
  writeFileSync(join(root, 'main.js'), `
    import "./storage.js";
    if (innerWidth === 780) {
      const s = document.createElement("script");
      s.src = ["/assets/", "late", ".js"].join("");
      document.head.appendChild(s);
    } else if (innerWidth === 760) {
      import(/* webpackChunkName: "compact" */ "./compact.js");
    } else {
      import(/* webpackChunkName: "wide" */ "./wide.js");
    }
  `);
  writeFileSync(join(root, 'wide.js'), ui);
  writeFileSync(join(root, 'compact.js'), 'document.title = "Compact";\n' + ui);
  writeFileSync(join(root, 'late.js'), 'throw Error("unrelated entry ran");');
  const input = { main: join(root, 'main.js'), late: join(root, 'late.js') };
  let metadata;
  if (format === 'vite') {
    const { build } = tools('vite');
    await build({ root, configFile: false, envFile: false, logLevel: 'silent',
      build: { manifest: true, modulePreload: false, minify: false, target: 'esnext', outDir: out,
        rollupOptions: { input, output: { entryFileNames: 'assets/[name].js', chunkFileNames: 'assets/[name].js',
          manualChunks: { storage: [join(root, 'storage.js')] } } } } });
    metadata = readFileSync(join(out, '.vite/manifest.json'), 'utf8');
  } else {
    assert.equal(format, 'webpack');
    const webpack = tools('webpack');
    const stats = await promisify(webpack)({ mode: 'production', context: root, entry: input, devtool: false,
      optimization: { minimize: false, splitChunks: false },
      output: { path: out, publicPath: '/', filename: 'assets/[name].js', chunkFilename: 'assets/[name].js' } });
    assert(!stats.hasErrors());
    metadata = JSON.stringify(stats.toJson({ all: false, entrypoints: true, chunks: true, ids: true, chunkRelations: true }));
  }
  const files = new Map(readdirSync(join(out, 'assets')).sort().map(name =>
    ['assets/' + name, readFileSync(join(out, 'assets', name), 'utf8')]));
  return { format, metadata, files };
}

// Constrain discovery to the build copied by the trusted fixture harness.
// Metadata and import specifiers are never used for filesystem or network IO.
const entry = 'assets/main.js';
function reachable(first, inspect) {
  const pending = new Set([first]);
  const found = new Set();
  for (const id of pending) {
    const node = inspect(id);
    assert(node, 'unresolved file');
    assert(node.file === entry || !node.entry, 'other entry');
    found.add(node.file);
    for (const link of node.imports) pending.add(link);
    for (const link of node.dynamic) pending.add(link);
  }
  return [...found].sort();
}

function fromMetadata(format, metadata, files) {
  assert(Buffer.byteLength(metadata) <= 65536);
  const data = JSON.parse(metadata);
  const chunks = new Map();
  let root;
  if (format === 'vite') {
    root = 'main.js';
    for (const [key, chunk] of Object.entries(data)) {
      chunks.set(key, { file: chunk.file, entry: chunk.isEntry === true,
        imports: chunk.imports ?? [], dynamic: chunk.dynamicImports ?? [] });
    }
  } else {
    assert.equal(format, 'webpack');
    assert.equal(data.entrypoints.main.chunks.length, 1);
    [root] = data.entrypoints.main.chunks;
    for (const chunk of data.chunks) {
      assert(Number.isInteger(chunk.id) && !chunks.has(chunk.id) && chunk.files.length === 1 && !chunk.siblings.length, 'chunk');
      chunks.set(chunk.id, { file: chunk.files[0], entry: chunk.entry, imports: [], dynamic: chunk.children });
    }
  }
  assert(chunks.get(root)?.entry && chunks.get(root).file === entry, 'entry');
  const seen = new Set();
  for (const { file, imports, dynamic } of chunks.values()) {
    assert(files.has(file) && !seen.has(file), 'unknown or duplicate file');
    seen.add(file);
    assert(Array.isArray(imports) && Array.isArray(dynamic) && imports.length + dynamic.length <= 16);
  }
  return reachable(root, id => chunks.get(id));
}

export function discover({ format, metadata, files }) {
  assert(files.size <= 16);
  let size = 0;
  for (const [file, body] of files) {
    assert(/^assets\/[a-z0-9_-]{1,30}\.js$/.test(file), 'asset path');
    assert(Buffer.byteLength(body) <= 2 * 1024 * 1024, 'size');
    size += Buffer.byteLength(body);
  }
  assert(size <= 12 * 1024 * 1024);
  const bootstrap = reachable(entry, file => {
    assert(files.has(file), 'unresolved file');
    const [requests] = lexer.parse(files.get(file));
    assert(requests.length <= 64, 'request limit');
    const imports = [];
    for (const { n, d } of requests) {
      if (d === -2) continue; // import.meta
      assert(typeof n === 'string' && /^\.\/[a-z0-9_-]{1,30}\.js$/.test(n), 'unresolved import');
      imports.push('assets/' + n.slice(2));
    }
    return { file, imports, dynamic: [] };
  });
  const manifest = metadata === undefined ? undefined : fromMetadata(format, metadata, files);
  const version = hash('sha256', JSON.stringify([format, metadata, [...files], manifest, bootstrap]));
  return { manifest, bootstrap, version };
}
