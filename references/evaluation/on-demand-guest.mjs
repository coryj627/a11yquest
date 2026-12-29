// Only fixed messages and request digests cross from this runner to the
// broker. The renderer receives the original response via Playwright.
import assert from 'node:assert/strict';
import { hash } from 'node:crypto';
import { routerPage } from './router-page.mjs';
import { isolated, fingerprint } from './application-runtime.mjs';
import { measure, validate, comparisonPlan, virtual } from './comparison-browser.mjs';

export function receipt(key, headers, body) {
  return fingerprint([key, headers, hash('sha256', body)]);
}

// Observe links without using request logs or a page-provided count.
// Only digests leave the controller. The host resolves them against the
// independently prepared deployment and can refuse unsupported layouts.
async function visible(session, arrived) {
  const { frameTree: { frame } } = await session.send('Page.getFrameTree');
  const source = arrived ? '/blog' : '/';
  const view = await routerPage(session, frame.id, virtual + source);
  return [...new Set(view.links.map(url => {
    const { pathname } = new URL(url);
    assert.equal(url, virtual + pathname);
    return fingerprint(pathname);
  }))].sort();
}

export async function visit(chromium, plan, scope, channel, expected) {
  assert.deepEqual(comparisonPlan(scope, plan.input), plan);
  const prior = expected && new Map(expected.receipts);
  const delivered = new Map();
  let bytes = 0;
  try {
    const { evidence } = await isolated(chromium, false, async (context, page) => {
      await page.setViewportSize({ width: 1280, height: scope.height });
      let links;
      return measure(page, virtual, scope.external, plan.input, {
        async predict(session, arrived) {
          await page.evaluate(() => document.fonts.ready.then(() => true));
          links = await visible(session, arrived);
          if (prior) assert.deepEqual(links, expected.stages[Number(arrived)]);
          const keys = await channel.predict(links);
          if (prior) {
            assert(keys.every(key => prior.has(key)));
            if (arrived) assert.deepEqual(keys, [...prior.keys()].sort());
          }
          return keys;
        },
        async confirm(session, arrived) {
          assert.deepEqual(await visible(session, arrived), links, 'Changed visible links');
        },
        cancel: channel.cancel,
        arrive: channel.arrive,
        async deliver(route, key, request) {
          if (prior) assert(prior.has(key));
          const { data, headers } = await channel.read(key);
          const body = validate({ request, data, headers });
          bytes += body.length;
          assert(bytes <= 12 * 1024 ** 2);
          const pin = receipt(key, headers, body);
          if (prior) assert(prior.get(key) === pin);
          await route.fulfill({ status: 200, headers, body });
          delivered.set(key, pin);
        },
      });
    });
    if (prior) assert.deepEqual([...delivered].sort(), expected.receipts);
    return evidence;
  } catch (error) {
    channel.cancel();
    throw error;
  }
}
