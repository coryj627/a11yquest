import { hash } from 'node:crypto';
import { publicAddress } from './public-guest.mjs';

// A syntactic match is never authority. Both the operator's snapshot and
// the independent runner require an exact address and reviewed file digest.
const menuPath = /^\/(?:(?:assets|static)\/)?(?:menu|navigation)\.json$/;

export function menuDataAddress(input) {
  if (typeof input !== 'string' || input.length > 2048) return;
  const url = URL.parse(input);
  if (!url || !menuPath.test(url.pathname) || !/^\?locale=[a-z]{2}(?:-[A-Z]{2})?$/.test(url.search)) return;
  try {
    if (publicAddress(url.origin + url.pathname).href + url.search === input) return url;
  } catch {}
}

export function menuDataCheck(pin, requireScope, counts, page) {
  let pending, closed = false;
  const check = ok => requireScope(ok, 'menuData', 'fetch');

  async function deliver(route, url, read) {
    const response = await read(url, 'fetch');
    const { body } = response;
    check(hash('sha256', body) === pin.sha256);
    const value = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(body));
    check(value !== null && typeof value === 'object');
    await Promise.all([
      page.waitForEvent('requestfinished', { predicate: request => request === route.request(), timeout: 5000 }),
      route.fulfill({ status: 200, ...response }),
    ]);
    counts.menuReads = 1;
  }

  return {
    matches: url => menuPath.test(url.pathname),
    supply(route, url, opening, read) {
      const request = route.request();
      check(!closed && !pending && request.resourceType() === 'fetch' &&
        !request.isNavigationRequest() && !request.postDataBuffer() &&
        !Object.hasOwn(request.headers(), 'authorization') && menuDataAddress(request.url()) &&
        hash('sha256', opening) === pin.page && hash('sha256', url.href) === pin.address);
      // Reserve the one slot before another route can enter, even while DNS
      // or the response is pending. read() owns the shared visit budget.
      pending = deliver(route, url, read);
      return pending;
    },
    async finish() {
      closed = true;
      check(pending);
      await pending;
      check(counts.menuReads === 1);
    },
  };
}
