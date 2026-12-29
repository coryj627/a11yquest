// Only fixed messages and request digests cross from this runner to the
// broker. The renderer receives the original response via Playwright.
import assert from 'node:assert/strict';
import { hash } from 'node:crypto';
import { returnLink } from './return-link.mjs';
import { routerPage } from './router-page.mjs';
import { isolated, fingerprint } from './application-runtime.mjs';
import { measure, validate, comparisonPlan, virtual } from './comparison-browser.mjs';

export function receipt(key, headers, body) {
  return fingerprint([key, headers, hash('sha256', body)]);
}

// Observe links without using request logs or a page-provided count.
// Only digests leave the controller. The host resolves them against the
// independently prepared deployment and can refuse unsupported layouts.
async function visible(session, arrived, target) {
  const { frameTree: { frame } } = await session.send('Page.getFrameTree');
  const source = arrived ? target ?? '/blog' : '/';
  const view = await routerPage(session, frame.id, virtual + source);
  return [...new Set(view.links.map(url => {
    const { pathname } = new URL(url);
    assert.equal(url, virtual + pathname);
    return pathname;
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
      // First contact has no trusted inventory. The ZIP always takes the
      // original pinned path, including its checks before each delivery.
      const incremental = scope.firstVisit === 'untrusted-v1' && !expected;
      const study = scope.study && (await import('./public-requirements.mjs')).comparison(
        context.browser(), scope.study, incremental, scope.task?.path);
      let links, proof, arrival;
      async function recheck() {
        if (proof) assert.equal(await returnLink(page, arrival, virtual, scope.task), proof, 'Return link changed');
      }
      const result = await measure(page, virtual, scope.external, plan.input, {
        task: scope.task, clientReturn: scope.observeReturn,
        async predict(session, arrived) {
          await page.evaluate(() => document.fonts.ready.then(() => true));
          const paths = await visible(session, arrived, scope.task?.path);
          if (arrived && scope.observeReturn && study.needsReturn(paths)) {
            arrival = session;
            proof = await returnLink(page, session, virtual, scope.task);
          }
          if (arrived && prior) assert.equal(proof, expected.returnLink);
          const compare = await study?.predict(session, paths, arrived, proof);
          links = paths.map(fingerprint).sort();
          if (prior) assert.deepEqual(links, expected.stages[Number(arrived)]);
          const keys = await channel.predict(links, proof);
          const predicted = compare?.(keys);
          if (scope.study === 'router') {
            if (prior && arrived) assert.equal(keys, fingerprint([...prior.keys()].sort()));
            return predicted;
          }
          if (prior) {
            assert(keys.every(key => prior.has(key)));
            if (arrived) assert.deepEqual(keys, [...prior.keys()].sort());
          }
          return keys;
        },
        async confirm(session, arrived) {
          const paths = await visible(session, arrived, scope.task?.path);
          assert.deepEqual(paths.map(fingerprint).sort(), links, 'Changed visible links');
          await recheck();
          const final = incremental ? channel.confirm(arrived, fingerprint([...delivered].sort())) : undefined;
          study?.confirm(final);
        },
        cancel: channel.cancel,
        arrive: channel.arrive,
        async deliver(route, key, request) {
          if (prior) assert(prior.has(key));
          if (study && request.type !== 'document') await study.beforeRead(key, request);
          await recheck();
          const { data, headers } = await channel.read(key);
          const body = validate({ request, data, headers });
          bytes += body.length;
          assert(bytes <= 12 * 1024 ** 2);
          const pin = receipt(key, headers, body);
          if (prior) assert(prior.get(key) === pin);
          if (study && request.type === 'fetch') study.response(key, body);
          else if (study && request.type === 'document') await study.document(body, key);
          else if (study && ['script', 'stylesheet'].includes(request.type)) study.source(key, body);
          await route.fulfill({ status: 200, headers, body });
          delivered.set(key, pin);
        },
      });
      if (proof) result.evidence.returnLink = proof;
      if (study) result.evidence.publicComparison = study.finish();
      return result;
    });
    if (prior) assert.deepEqual([...delivered].sort(), expected.receipts);
    return evidence;
  } catch (error) {
    channel.cancel();
    throw error;
  }
}
