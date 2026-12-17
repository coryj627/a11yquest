import assert from 'node:assert/strict';
import { restrictRequests } from '../../skills/a11yquest-playwright/scripts/network.mjs';

// Operator-only browser for a disposable loopback site.
export function localGuest(browser, url) {
  const origin = new URL(url).origin;
  let page;
  const fixture = {
    url,
    async open(url, counts, signal) {
      page = await browser.newPage({ serviceWorkers: 'block', acceptDownloads: false });
      let closing;
      const close = () => closing ??= page.close();
      signal.addEventListener('abort', close, { once: true });
      await restrictRequests(page, origin, counts);
      await page.goto(url);
      return { page, close, guard: {
        arm(next) { assert.equal(new URL(next).origin, origin); },
        confirm() { assert.equal(new URL(page.url()).origin, origin); },
      } };
    },
  };
  return Object.assign(fixture, { getPage: () => page });
}
