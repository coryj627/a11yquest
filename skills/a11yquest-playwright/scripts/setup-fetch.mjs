import { diagnosePath } from './path-diagnostic.mjs';
import { hash } from 'node:crypto';
import { publicAddress } from './public-guest.mjs';

// Shared by exploration and the exported runner. The host never fetches
// these addresses. Only denials before the first observation can qualify.
export function setupFetch(page, counts, requireScope, unsafeGuestAction) {
  const denials = new Map();
  let closed = false;
/* xhr */  let filter, xhrDigest;
  const frame = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => resolve())));
  return {
/* xhr */    // Only a verified outcome on the opening page can use this path.
/* xhr */    // During replay the previously denied address must still be XHR.
/* xhr */    forOutcome(expectedDigest) {
/* xhr */      requireScope(!closed && !filter, 'unverified', 'xhr');
/* xhr */      filter = { expectedDigest };
/* xhr */    },
/* xhr */    get xhrDigest() { return xhrDigest; },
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
      requireScope(target.href + url.search === request.url() && !unsafeGuestAction(target.pathname), 'path', 'request');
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
      await frame();
      closed = true;
      if (expected) requireScope(expected.length === denials.size && expected.every(key => denials.has(key)),
        'fetchChanged', 'request');
/* xhr */      if (expected) requireScope(xhrDigest === filter?.expectedDigest, 'fetchChanged', 'xhr');
      if (!denials.size) return;
      const failures = await Promise.all(denials.values());
      requireScope(failures.every(([request]) => request.failure()?.errorText.startsWith('net::ERR_BLOCKED_BY_CLIENT')),
        'unverified', 'request');
      counts.withheldFetches = denials.size;
/* xhr */      if (xhrDigest) counts.withheldXHR = 1;
      // Give the browser a rendering turn for rejection handlers and errors.
      await frame();
    },
    confirm() {
      closed = true;
      requireScope(!denials.size || counts.withheldFetches === denials.size, 'unverified', 'request');
    },
  };
}
