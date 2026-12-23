import assert from 'node:assert/strict';
import { restrictRequests } from '../../skills/a11yquest-playwright/scripts/network.mjs';

// Operator-only browser for a disposable loopback site.
export function localGuest(browser, url) {
  const origin = new URL(url).origin;
  let page;
  const fixture = {
    url,
    async open(url, counts, signal) {
      const tab = await browser.newPage({ serviceWorkers: 'block', acceptDownloads: false });
      page = tab;
      let closing;
      const close = () => closing ??= tab.context().close();
      signal.addEventListener('abort', close, { once: true });
      if (signal.aborted) {
        await close();
        signal.throwIfAborted();
      }
      await restrictRequests(tab, origin, counts);
      await tab.goto(url);
      return { page: tab, close, guard: {
        arm(next) { assert.equal(new URL(next).origin, origin); },
        confirm() { assert.equal(new URL(tab.url()).origin, origin); },
      } };
    },
  };
  return Object.assign(fixture, { getPage: () => page });
}
