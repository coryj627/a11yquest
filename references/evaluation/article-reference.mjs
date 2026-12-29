// Ordinary Chromium control only. All files come from memory, including
// the examples of what the missing dependencies might do. No passthrough.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '../ilts-04/node_modules/@playwright/test/index.mjs';
import { virtual } from './comparison-browser.mjs';
import { edition, external, index } from './article-edition.fixture.mjs';
import { journalFont } from './multipage-areas.fixture.mjs';
import { resource } from './multipage-assets.mjs';

export async function checkEdition(build, end, input, { css = '', script = '', site, urls = external, catalog } = {}) {
  const files = site ? new Map(site) : edition();
  files.set(journalFont, readFileSync(join(build, journalFont)));
  const substitutes = new Map(urls.map((url, i) => [url, ['', '', css, script][i]]));
  const browser = await chromium.launch({ args: ['--host-resolver-rules=MAP * ~NOTFOUND'] });
  try {
    const page = await browser.newPage({ serviceWorkers: 'block', acceptDownloads: false, offline: true });
    const tabs = [], paths = [], colors = [], requests = [];
    let unexpected = false;
    await page.route('**/*', route => {
      const request = route.request();
      const url = request.url();
      const path = url.slice(virtual.length);
      const remote = substitutes.has(url);
      if (request.method() !== 'GET' || request.postDataBuffer() || request.frame() !== page.mainFrame() ||
          !(remote || (url.startsWith(virtual + '/') && files.has(path)))) {
        unexpected = true;
        return route.abort();
      }
      if (remote) requests.push(url);
      const body = remote ? substitutes.get(url) : files.get(path);
      const declared = catalog?.find(([address]) => address === (remote ? url : path));
      const headers = declared ? {
        'content-type': declared[1] === 'script' ? 'text/javascript' : 'text/css', 'x-content-type-options': 'nosniff',
      } : resource(remote ? new URL(url).pathname : path, request.resourceType(), true).headers;
      return route.fulfill({ status: 200, headers, body });
    });
    await page.goto(virtual + '/');
    async function check(path, title) {
      await page.waitForLoadState('load');
      assert.equal(page.url(), virtual + path);
      assert.equal(unexpected, false);
      assert.deepEqual(requests.splice(0).sort(), urls.toSorted());
      const heading = page.getByRole('main').getByRole('heading').first();
      assert.equal(await heading.innerText(), title);
      assert(await heading.isVisible());
      paths.push(path);
      colors.push(await heading.evaluate(el => getComputedStyle(el).color));
    }
    await check('/', 'Field notes');
    for (const [region, name, target] of [['navigation', 'Guides', index], ['main', end.heading, end.path]]) {
      const link = page.getByRole(region).getByRole('link', { name, exact: true });
      if (!await link.isVisible()) return { paths, stop: 'hidden' };
      assert.equal(await link.count(), 1);
      assert.equal(await link.getAttribute('href'), target);
      let n = 0;
      if (input === 'keyboard') {
        while (n < 24 && !await link.and(page.locator(':focus-visible')).count()) {
          await page.keyboard.press('Tab');
          n++;
        }
        if (!await link.and(page.locator(':focus-visible')).count()) return { paths, stop: 'unreachable' };
        await page.keyboard.press('Enter');
      } else await link.click();
      tabs.push(n);
      await page.waitForURL(virtual + target);
      await check(target, name);
    }
    return { paths, tabs, colors };
  } finally { await browser.close(); }
}
