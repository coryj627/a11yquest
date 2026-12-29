// #394. Static lab resources only. Request identity is independent of
// the serving port. Which page used it is checked separately on every visit.
import assert from 'node:assert/strict';
import { fingerprint } from './application-runtime.mjs';
import { allowed } from './first-party.mjs';

const media = {
  html: ['document', 'text/html'], js: ['script', 'text/javascript'], css: ['stylesheet', 'text/css'],
  svg: ['image', 'image/svg+xml'], woff2: ['font', 'font/woff2'],
};

export function resource(path, expected) {
  assert(typeof path === 'string' && path.length <= 200 &&
    /^\/(?:[a-z0-9_-]+\/){0,3}[a-z0-9_-]+(?:\.min)?\.(?:js|css|svg|woff2|html)$/.test(path) &&
    allowed(path.replaceAll('_', '-')), 'Outside static policy');
  const [type, mime] = media[path.split('.').at(-1)];
  if (expected) assert.equal(type, expected);
  return { path, type, id: fingerprint({ path, type }),
    headers: { 'content-type': mime, 'x-content-type-options': 'nosniff' } };
}

export function bytes(file, response) {
  assert.deepEqual(response.headers, file.headers);
  assert(typeof response.data === 'string' && response.data.length <= 4 * Math.ceil(2 * 1024 ** 2 / 3));
  const body = Buffer.from(response.data, 'base64');
  assert(body.length && body.length <= 2 * 1024 ** 2 && body.toString('base64') === response.data);
  return body;
}

export const label = value => typeof value === 'string' && /^[A-Za-z][A-Za-z0-9 -]{0,79}$/.test(value) && allowed(value);

// Only a literal static chapter under the current directory. Reject
// credentials, queries, fragments and traversal before URL normalization.
export function destination(current, raw) {
  assert(typeof raw === 'string' && raw.length <= 200 && /^\/?(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.html$/.test(raw),
    'Invalid chapter address');
  const target = new URL(raw, current);
  const directory = new URL('.', current);
  assert(target.href.startsWith(directory.href) && target.href !== current, 'Outside chapter directory');
  return resource(target.pathname, 'document');
}

export function documents(plan) {
  assert(['keyboard', 'click'].includes(plan.input));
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
    assert(label(page.heading));
  }
  return plan.pages.map(({ path }) => resource(path, 'document'));
}
