// Only fixed messages and request digests cross from this runner to the
// broker. The renderer receives the original response via Playwright.
import assert from 'node:assert/strict';
import { hash } from 'node:crypto';
import { isolated, fingerprint } from './application-runtime.mjs';
import { measure, validate, comparisonPlan, virtual } from './comparison-browser.mjs';

export function receipt(key, headers, body) {
  return fingerprint([key, headers, hash('sha256', body)]);
}

export async function visit(chromium, plan, scope, channel, expected) {
  assert.deepEqual(comparisonPlan(scope, plan.input), plan);
  const prior = expected && new Map(expected);
  const delivered = new Map();
  let bytes = 0;
  try {
    const { evidence } = await isolated(chromium, false, (context, page) =>
      measure(page, virtual, scope.external, plan.input, {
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
      }));
    assert.equal(delivered.size, 31);
    if (prior) assert.deepEqual([...delivered].sort(), expected);
    return evidence;
  } catch (error) {
    channel.cancel();
    throw error;
  }
}
