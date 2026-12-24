// #249. Only the trusted, frozen lab output. Parse the build manifest as
// data using the same parser as direct-import.mjs. Never import the file.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const parser = createRequire(new URL('../ilts-04/package.json', import.meta.url));
export function linkModule(bytes) {
  assert(bytes.length > 0 && bytes.length <= 65536);
  const source = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  const { babelParse, types } = parser('playwright/lib/transform/babelBundle');
  const maps = [];
  types.traverseFast(babelParse(source, 'client.js', true), node => {
    if (node.type === 'ObjectProperty' && node.key.value === 'clientModules' && !node.computed) {
      maps.push(node.value);
    }
  });
  assert.equal(maps.length, 1);
  assert.equal(maps[0].type, 'ObjectExpression');
  const modules = new Map();
  for (const { type, computed, key, value } of maps[0].properties) {
    assert(type === 'ObjectProperty' && !computed && key.type === 'StringLiteral' && !modules.has(key.value));
    assert(value.type === 'CallExpression' && value.callee.type === 'Identifier' && value.callee.name === 'e');
    const [id] = value.arguments;
    assert(id.type === 'NumericLiteral' && Number.isSafeInteger(id.value) && id.value > 0);
    modules.set(key.value, id.value);
  }
  const id = modules.get('[project]/node_modules/next/dist/client/app-dir/link.js');
  assert(id && [...modules.values()].filter(n => n === id).length === 1);
  return id;
}

// Embedded in both disposable guests. Accept only the simple server-rendered
// header used here, with one visible anchor for every declared link. No
// script execution or observation of traffic. Only the separate public
// experiment can provide an alternative check for the component record.
export function linkKinds(view, pin, digest, checkPublic) {
  function requireEvidence(ok) {
    if (!ok) throw Error('Unsupported link evidence');
  }
  const { scripts, links, source } = view;
  requireEvidence(Array.isArray(scripts) && scripts.length > 0 && scripts.length <= 16 &&
    digest(JSON.stringify(scripts)) === pin.payload &&
    (checkPublic ? !Object.hasOwn(pin, 'module') : Number.isSafeInteger(pin.module)));
  const prefix = 'self.__next_f.push(';
  let data = '';
  for (const script of scripts) {
    requireEvidence(script.startsWith(prefix) && script.endsWith(')') && script.length <= 65536);
    const record = JSON.parse(script.slice(prefix.length, -1));
    requireEvidence(Array.isArray(record) && record.length === 2 && record[0] === 1 && typeof record[1] === 'string');
    data += record[1];
    requireEvidence(data.length <= 65536);
  }
  const rows = new Map();
  for (const line of data.trimEnd().split('\n')) {
    const i = line.indexOf(':');
    const key = line.slice(0, i);
    requireEvidence(i > 0 && /^[0-9a-f]+$/.test(key));
    const value = line.slice(i + 1);
    // An empty stream can open and close on the same ID. It can never
    // supply a page or module. Reject every other repeated record.
    if (rows.has(key)) requireEvidence(rows.get(key) === 'X' && value === 'C');
    else requireEvidence(value !== 'C');
    rows.set(key, value);
  }
  requireEvidence(![...rows.values()].includes('X'));
  const root = JSON.parse(rows.get('0'));
  requireEvidence(root.c.join('/') === new URL(source).pathname && root.q === '');
  function children(node, tag) {
    requireEvidence(Array.isArray(node) && node[0] === '$' && node[1] === tag);
    return node[3].children;
  }
  const shell = root.t.t.d.r[3].children;
  const body = children(children(shell[1], 'html'), 'body');
  const menu = children(children(body[0], 'header'), 'nav');
  requireEvidence(Array.isArray(menu) && menu.length === links.length && new Set(links).size === links.length);
  return menu.map((node, index) => {
    const [marker, type, key, props] = node;
    requireEvidence(Array.isArray(node) && marker === '$' && key === null && node.length === 4 &&
      typeof props.children === 'string' && typeof props.href === 'string' && /^\/[a-z]{1,31}$/.test(props.href) &&
      new URL(props.href, source).href === links[index] &&
      Object.keys(props).every(k => ['href', 'children', 'prefetch'].includes(k)));
    if (type === 'a') {
      requireEvidence(!Object.hasOwn(props, 'prefetch'));
      return 'document';
    }
    requireEvidence(typeof type === 'string' && /^\$L[0-9a-f]+$/.test(type));
    const row = rows.get(type.slice(2));
    requireEvidence(row?.startsWith('I['));
    const ref = JSON.parse(row.slice(1));
    requireEvidence(Array.isArray(ref) && ref.length === 3 && Array.isArray(ref[1]) && ref[2] === '');
    if (checkPublic) checkPublic(ref, rows);
    else requireEvidence(ref[0] === pin.module);
    if (props.prefetch === false) return 'on-click';
    requireEvidence(!Object.hasOwn(props, 'prefetch'));
    return 'prefetch';
  });
}
