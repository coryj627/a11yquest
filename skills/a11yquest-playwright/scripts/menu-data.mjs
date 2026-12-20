import { menuDestination } from './menu-links.mjs';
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
/* inventory */  let destination, first = true;
  const check = ok => requireScope(ok, 'menuData', 'fetch');

  async function deliver(route, url, read) {
    const response = await read(url, 'fetch');
    const { body } = response;
/* inventory */    if (!pin.publicLinks)
    check(hash('sha256', body) === pin.sha256);
    const value = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(body));
    check(value !== null && typeof value === 'object');
/* inventory */    if (pin.publicLinks) {
/* inventory */      destination = menuDestination(pin, url.origin, body, value);
/* inventory */      check(destination);
/* inventory */    }
    await Promise.all([
      page.waitForEvent('requestfinished', { predicate: request => request === route.request(), timeout: 5000 }),
      route.fulfill({ status: 200, ...response }),
    ]);
    counts.menuReads = 1;
  }

  return {
/* inventory */    changing: Boolean(pin.publicLinks),
/* inventory */    beforeNavigation(address) {
/* inventory */      if (pin.publicLinks && first) {
/* inventory */        check(destination === address);
/* inventory */        first = false;
/* inventory */      }
/* inventory */    },
    // Capture the platform callback before page code can replace it. The
    // host still decides when to request the single setup rendering turn.
    install() {
      return page.addInitScript(() => {
        const next = window.requestAnimationFrame.bind(window);
        const NativePromise = Promise;
        Object.defineProperty(window, '__a11yQuestSetupTurn', {
          value: () => new NativePromise(resolve => next(() => resolve())),
        });
      });
    },
    turn: () => page.evaluate(() => window.__a11yQuestSetupTurn()),
    supply(route, url, opening, read) {
      // Other menu files still follow the ordinary local denial policy.
      if (url.href.length > 2048 || hash('sha256', url.href) !== pin.address) return;
      const request = route.request();
      check(!closed && !pending && request.resourceType() === 'fetch' &&
        !request.isNavigationRequest() && !request.postDataBuffer() &&
        !Object.hasOwn(request.headers(), 'authorization') && menuDataAddress(request.url()) &&
        hash('sha256', opening) === pin.page);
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
