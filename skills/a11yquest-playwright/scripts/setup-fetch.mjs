import { menuDataCheck } from './menu-data.mjs';
import { diagnosePath } from './path-diagnostic.mjs';
import { hash } from 'node:crypto';
import { publicAddress } from './public-guest.mjs';

// Shared by exploration and the exported runner. The host never fetches
// these addresses. Only denials before the first observation can qualify.
export function setupFetch(page, counts, requireScope, unsafeGuestAction) {
  const denials = new Map();
  let closed = false;
/* data */  let menu;
/* xhr */  let filter, xhrDigest;
  const frame = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => resolve())));
  return {
/* xhr */    // Only a verified outcome on the opening page can use this path.
/* xhr */    // During replay the previously denied address must still be XHR.
/* xhr */    forOutcome(expectedDigest) {
/* xhr */      requireScope(!closed && !filter, 'unverified', 'xhr');
/* xhr */      filter = { expectedDigest };
/* xhr */    },
/* bag */    blockMenuBag() {
/* bag */      requireScope(filter && !closed && !filter.menuBag, 'unverified', 'xhr');
/* bag */      filter.menuBag = true;
/* bag */    },
/* xhr */    get xhrDigest() { return xhrDigest; },
/* data */    configureMenu(pin) {
/* data */      requireScope(!closed && !menu, 'menuData', 'fetch');
/* data */      menu = menuDataCheck(pin, requireScope, counts, page);
/* data */      return menu.install();
/* data */    },
/* data */    get menu() { return menu; },
    get digests() { return [...denials.keys()].sort(); },
    withhold(route, url) {
      const request = route.request();
/* xhr */      const xhr = request.resourceType() === 'xhr';
/* xhr */      if (xhr) requireScope(filter && !closed, filter ? 'fetchLate' : 'query', 'xhr');
      requireScope(!closed, 'fetchLate', 'request');
      requireScope(!request.isNavigationRequest() && !request.postDataBuffer() &&
        !Object.hasOwn(request.headers(), 'authorization') && request.url().length <= 2048, 'query', 'request');
/* author */      diagnosePath(counts, requireScope, request.resourceType(), url, request, () => {
      const target = publicAddress(url.origin + url.pathname);
/* bag */      // This changes only whether to stop after a local denial. Remove
/* bag */      // one shopping term and reject any other protected action.
/* bag */      const words = target.pathname.replace(/[-_./]+/g, ' ');
/* bag */      const rest = words.replace(/\b(?:cart|bag|basket)\b/i, ' ');
/* bag */      if (xhr && filter.menuBag && target.href + url.search === request.url() &&
/* bag */          rest !== words && !unsafeGuestAction(rest) &&
/* bag */          !/\b(?:add|put|update|edit|change|set|clear|empty|move|merge)\b/i.test(rest)) {
/* bag */        filter.withheldBag = true;
/* bag */      } else {
      requireScope(target.href + url.search === request.url() && !unsafeGuestAction(target.pathname), 'path', 'request');
/* bag */      }
/* author */      });
      const key = hash('sha256', request.url());
      requireScope(!denials.has(key), 'fetchRepeated', 'request');
/* xhr */      if (xhr) {
/* xhr */        requireScope(!xhrDigest, 'fetchRepeated', 'xhr');
/* xhr */        requireScope(filter.expectedDigest === undefined || filter.expectedDigest === key, 'fetchChanged', 'xhr');
/* xhr */        xhrDigest = key;
/* xhr */      }
      const denial = Promise.all([
        page.waitForEvent('requestfailed', { predicate: failed => failed === request, timeout: 5000 }),
        route.abort('blockedbyclient'),
      ]);
      denials.set(key, denial);
      return denial;
    },
    async ready(expected) {
      // A route can arrive just after the load event. Close the window before
      // checking the denials and never reopen it for an action or a later page.
/* data */      if (menu) await menu.turn();
/* data */      else
      await frame();
      closed = true;
/* data */      if (menu) {
/* data */        await menu.finish();
/* data */        await menu.turn();
/* data */      }
      if (expected) requireScope(expected.length === denials.size && expected.every(key => denials.has(key)),
        'fetchChanged', 'request');
/* xhr */      if (expected) requireScope(xhrDigest === filter?.expectedDigest, 'fetchChanged', 'xhr');
/* bag */      if (expected && filter?.menuBag) requireScope(filter.withheldBag, 'fetchChanged', 'xhr');
      if (!denials.size) return;
      const failures = await Promise.all(denials.values());
      requireScope(failures.every(([request]) => request.failure()?.errorText.startsWith('net::ERR_BLOCKED_BY_CLIENT')),
        'unverified', 'request');
      counts.withheldFetches = denials.size;
/* xhr */      if (xhrDigest) counts.withheldXHR = 1;
/* bag */      if (filter?.withheldBag) counts.withheldBag = 1;
      // Give the browser a rendering turn for rejection handlers and errors.
      await frame();
    },
    confirm() {
      closed = true;
      requireScope(!denials.size || counts.withheldFetches === denials.size, 'unverified', 'request');
    },
  };
}
