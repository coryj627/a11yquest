// #394 and #400. Static lab resources only. Request identity is independent of
// the serving port. Which page used it is checked separately on every visit.
import assert from 'node:assert/strict';
import { fingerprint } from './application-runtime.mjs';
import { allowed } from './first-party.mjs';
import { publicAddress } from '../../skills/a11yquest-playwright/scripts/public-guest.mjs';

const media = {
  html: ['document', 'text/html'], js: ['script', 'text/javascript'], css: ['stylesheet', 'text/css'],
  svg: ['image', 'image/svg+xml'], woff2: ['font', 'font/woff2'],
};

export function resource(path, expected, versioned = false) {
  assert(typeof path === 'string' && path.length <= 200 && allowed(path.replaceAll('_', '-')), 'Outside static policy');
  // Only a document grant can give an extensionless path an HTML type.
  // Preserve the literal slash in the request, receipt and next URL base.
  const article = expected === 'document' && (path === '/' ||
    /^\/(?:[a-z0-9][a-z0-9_-]*\/){0,3}[a-z0-9][a-z0-9_-]*\/?$/.test(path));
  // The opt-in publication uses one short integer edition on JS and CSS.
  // Keep the complete address in both the wire request and the identifier.
  const base = versioned ? path.replace(/(?<=\.(?:js|css))\?v=[1-9]\d{0,2}$/, '') : path;
  const suffix = /^\/(?:[a-z0-9_-]+\/){0,3}[a-z0-9_-]+(?:\.min)?\.(js|css|svg|woff2|html)$/.exec(base)?.[1];
  assert(article || suffix, 'Outside static policy');
  return fileRecord(path, article ? 'html' : suffix, expected);
}

function fileRecord(path, suffix, expected) {
  const [type, mime] = media[suffix];
  if (expected) assert.equal(type, expected);
  return { path, type, id: fingerprint({ path, type }),
    headers: { 'content-type': mime, 'x-content-type-options': 'nosniff' } };
}

// Build the exact file identity. The caller checks it against either the
// operator's catalog or the isolated HTML discovery policy before use.
export function selectorFile(path, kind, source) {
  assert(typeof path === 'string' && path.length <= 200 && ['script', 'stylesheet'].includes(kind));
  const mark = path.indexOf('?');
  assert(mark > 0, 'Missing selector');
  const base = path.slice(0, mark);
  const query = path.slice(mark);
  assert(allowed(query), 'Protected selector');
  const edition = /^\?edition=[1-9]\d{0,2}(?:\.\d{1,2})?$/;
  if (base.startsWith('/')) {
    assert(kind === 'stylesheet' && edition.test(query), 'Unexpected local selector');
    resource(base, kind);
    return { ...fileRecord(path, 'css', kind), selector: true };
  }
  const url = publicAddress(base);
  assert(url.origin !== source && base === url.href && allowed(url.pathname) &&
    /^\/(?:[a-z][a-z0-9-]*\/){0,3}[a-z][a-z0-9-]*$/.test(url.pathname), 'Unexpected provider path');
  assert(edition.test(query) || (kind === 'stylesheet' &&
    /^\?theme=[a-z]{1,12}&edition=[1-9]\d{0,2}$/.test(query)), 'Unexpected provider selector');
  const file = fileRecord(url.pathname + query, kind === 'script' ? 'js' : 'css', kind);
  return { ...file, origin: url.origin, id: fingerprint([url.origin, file.id]) };
}

export function bytes(file, response) {
  assert.deepEqual(response.headers, file.headers);
  assert(typeof response.data === 'string' && response.data.length <= 4 * Math.ceil(2 * 1024 ** 2 / 3));
  const body = Buffer.from(response.data, 'base64');
  assert(body.length && body.length <= 2 * 1024 ** 2 && body.toString('base64') === response.data);
  return body;
}

export const label = value => typeof value === 'string' && /^[A-Za-z][A-Za-z0-9 -]{0,79}$/.test(value) && allowed(value);

// Only a literal article under the current URL directory. Reject
// credentials, queries, fragments and traversal before URL normalization.
export function destination(current, raw) {
  assert(typeof raw === 'string' && raw.length <= 200 && /^\/?(?:[a-z0-9_-]+\/)*[a-z0-9_-]+(?:\.html|\/)?$/.test(raw),
    'Invalid chapter address');
  const target = new URL(raw, current);
  const directory = new URL('.', current);
  assert(target.href.startsWith(directory.href) && target.href !== current, 'Outside chapter directory');
  return resource(target.pathname, 'document');
}

export function documents(plan) {
  assert(['keyboard', 'click'].includes(plan.input));
  if (plan.limited !== undefined) assert(plan.names && plan.limited === true);
  if (plan.external !== undefined) {
    assert(plan.names && !plan.limited && Array.isArray(plan.external) && plan.external.length > 0 &&
      plan.external.length <= 4 && plan.external.every(key => /^[a-f0-9]{64}$/.test(key)));
    assert.deepEqual(plan.external, [...new Set(plan.external)].sort(), 'Ambiguous provider scope');
  }
  if (plan.fromHTML !== undefined) {
    assert(plan.fromHTML === true && plan.external && plan.catalog === undefined, 'Conflicting file policy');
  }
  if (plan.catalog !== undefined) {
    assert(plan.external && Array.isArray(plan.catalog) && plan.catalog.length <= 5 &&
      plan.catalog.every(key => typeof key === 'string' && /^[a-f0-9]{64}$/.test(key)) &&
      plan.external.every(key => plan.catalog.includes(key)));
    assert.deepEqual(plan.catalog, [...new Set(plan.catalog)].sort(), 'Ambiguous catalog');
  }
  if (plan.names) {
    assert(Array.isArray(plan.names) && plan.names.length === 2 && plan.names.every(label));
    assert(plan.names[0] !== plan.names[1] && !plan.pages && !plan.navigation);
    if (plan.areas !== undefined) {
      assert(Array.isArray(plan.areas) && plan.areas.length === 2 &&
        plan.areas.every(area => ['page', 'header', 'main'].includes(area)));
    }
    return [resource(plan.start, 'document')];
  }
  assert(Array.isArray(plan.pages) && plan.pages.length === 3 && new Set(plan.pages.map(p => p.path)).size === 3);
  assert(label(plan.navigation));
  for (const page of plan.pages) {
    assert.deepEqual(Object.keys(page).sort(), ['heading', 'path']);
    // Keep the fixed-path comparison limited to its original HTML files.
    assert(page.path.endsWith('.html') && label(page.heading));
  }
  return plan.pages.map(({ path }) => resource(path, 'document'));
}
