import assert from 'node:assert/strict';
import test from 'node:test';
import { publicAddress } from '../../skills/a11yquest-playwright/scripts/public-guest.mjs';
import { unsafeGuestAction } from '../../skills/a11yquest-playwright/scripts/interactive.mjs';
import { start } from '../playwright/document-transport.mjs';
import { routerDenial } from './router-denials.mjs';

const blog = start + 'blog';
const query = '?_rsc=abCDE0123_fgh-JK';
const prefetch = { rsc: '1', 'next-url': '/', 'next-router-prefetch': '1', 'next-router-segment-prefetch': '/_tree' };
const transition = { rsc: '1', 'next-url': '/', 'next-router-state-tree': 'test-state' };

function classify({ target = blog + query, headers = prefetch, source = start, clicked = false, destination = blog, override } = {}) {
  const request = { url: () => target, resourceType: () => 'fetch', method: () => 'GET',
    isNavigationRequest: () => false, redirectedFrom: () => null, postDataBuffer: () => null, ...override };
  return routerDenial(request, headers, source, clicked, publicAddress, unsafeGuestAction, destination);
}

test('only the router value varies within a denial identity', () => {
  const original = classify();
  assert.deepEqual(original, [start, 'prefetch', blog]);
  assert.deepEqual(classify({ target: blog + '?_rsc=zyxwvuts98765432' }), original);
  assert.notDeepEqual(classify({ target: start + query }), original);
  assert.deepEqual(classify({ clicked: true, headers: transition }), [start, 'transition', blog, 'test-state']);
  assert.deepEqual(classify({ source: blog, headers: { ...prefetch, 'next-url': '/blog' }, clicked: true }),
    [blog, 'prefetch', blog]);
});

test('the same two phases require the exact frozen destination on either site', () => {
  const destination = start + 'about';
  const target = destination + query;
  const action = { target, clicked: true, headers: transition };
  const arrival = { clicked: true, source: destination, headers: { ...prefetch, 'next-url': '/about' } };
  assert.equal(classify(action), undefined);
  assert.equal(classify(arrival), undefined);
  assert.deepEqual(classify({ ...action, destination }), [start, 'transition', destination, 'test-state']);
  assert.deepEqual(classify({ ...arrival, destination }), [destination, 'prefetch', blog]);
  for (const other of [blog, start, target, 'https://elsewhere.invalid/about', null]) {
    assert.equal(classify({ ...action, destination: other }), undefined);
    assert.equal(classify({ ...arrival, destination: other }), undefined);
  }
});

test('a long linked title can only be classified as a refusal', () => {
  const title = blog + '/a-long-title-from-the-destination-page';
  assert.throws(() => publicAddress(title));
  assert.deepEqual(classify({ target: title + query }), [start, 'prefetch', title]);
  assert.equal(classify({ target: title + query, headers: transition, clicked: true }), undefined);
  assert.equal(classify({ target: start + 'a'.repeat(32) + query }), undefined);
  assert.equal(classify({ target: start + 'my-secret-token' + query }), undefined);
});

test('reject other parameters, spellings, origins, protected paths and request kinds', () => {
  for (const suffix of ['', '?_rsc=', '?rsc=abCDE0123_fgh-JK', query.slice(0, -1), query + 'x', query + '#fragment',
    query + '&', query + '&a=1', query + '&' + query.slice(1), query.replace('C', '%43'), query.replace('C', '+')]) {
    assert.equal(classify({ target: blog + suffix }), undefined);
  }
  for (const prefix of ['https://other.example.org/blog', start.replace('https://', 'https://user@'),
    start + 'checkout', start + 'login', start + 'a%20b', start + 'a//b', start + 'a/../b']) {
    assert.equal(classify({ target: prefix + query }), undefined);
  }
  for (const override of [{ resourceType: () => 'xhr' }, { method: () => 'POST' }, { isNavigationRequest: () => true },
    { redirectedFrom: () => ({}) }, { postDataBuffer: () => Buffer.from('body') }]) {
    assert.equal(classify({ override }), undefined);
  }
});

test('reject credentials, unknown headers, ambiguous roles, stale pages and misplaced transitions', () => {
  assert.deepEqual(classify({ headers: { ...prefetch, 'accept-language': 'en-US' } }), classify());
  for (const change of [{ authorization: '' }, { cookie: 'session' }, { 'x-other': '1' }, { rsc: '0' },
    { 'accept-language': 'en-US, other' },
    { 'next-url': '/blog' }, { 'next-router-prefetch': '0' }, { 'next-router-segment-prefetch': 'other' },
    { 'next-router-state-tree': 'both' }]) assert.equal(classify({ headers: { ...prefetch, ...change } }), undefined);
  assert.equal(classify({ headers: transition }), undefined);
  assert.equal(classify({ clicked: true }), undefined);
  assert.equal(classify({ headers: transition, clicked: true, target: start + query }), undefined);
  assert.equal(classify({ headers: { ...transition, 'next-router-state-tree': '' }, clicked: true }), undefined);
  assert.equal(classify({ headers: { ...transition, 'next-router-state-tree': 'x'.repeat(513) }, clicked: true }), undefined);
  assert.equal(classify({ source: blog, clicked: true, headers: { ...transition, 'next-url': '/blog' } }), undefined);
});
