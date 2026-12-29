// Host-side lab helpers. Only the harness can provide a parser, a reviewed
// record and a one-visit connection to its disposable loopback application.
import assert from 'node:assert/strict';
import { chromium } from '../ilts-04/node_modules/@playwright/test/index.mjs';
import { fingerprint, isolated } from './application-runtime.mjs';
import { localRead, oneVisit } from './on-demand-broker.mjs';
import { reviewedZip, runZip } from './on-demand-lab.mjs';
import { publicHost } from './public-host.mjs';

export function offline(run) {
  return isolated(chromium, false, async context => {
    const page = await context.browser().newPage({ offline: true, javaScriptEnabled: false,
      serviceWorkers: 'block', acceptDownloads: false });
    try {
      await page.context().route('**/*', route => route.abort());
      return await run(page);
    } finally { await page.close(); }
  });
}

// Stage digests remain separate from discovery. Compare only after the
// host has verified the last response it can derive.
export function checked(host, external, compare) {
  let expected, complete = false;
  const commitments = [];
  return {
    async predict(visible, proof) {
      if (proof !== undefined) await host.verifyReturn(visible, proof);
      host.predict(visible);
      expected = compare.predict(visible);
      return expected;
    },
    async read(key) {
      const response = await host.read(key);
      assert.equal(host.external, external);
      const required = host.required();
      if (expected && host.stats.verified === required.size) {
        const actual = fingerprint([...required].sort());
        assert.equal(actual, expected);
        commitments.push(actual);
        complete = true;
      }
      return response;
    },
    arrive() {
      assert(complete);
      host.arrive();
      compare.arrive?.();
      complete = false;
      expected = undefined;
    },
    cancel() { host.cancel(); compare.cancel?.(); },
    finish() {
      assert(complete && commitments.length === 2);
      return { publicRecord: host.finish(), commitments };
    },
  };
}

// A separate replay grant has no deployment handle or reference channel.
// Every response must match an original receipt before discovery or delivery.
export function pinnedGrant(record, journey, zip, options) {
  assert(record && record.review === fingerprint(journey), 'Unknown review');
  reviewedZip(zip, record.review);
  const spend = oneVisit();
  return async (parser, port, signal) => {
    spend();
    const host = publicHost(parser, localRead.bind(null, port), record.publicRecord, signal, record.task, record.clientReturn);
    let index = 0;
    const channel = checked(host, record.external, { predict: () => record.commitments[index++] });
    let refusal, stopped = false;
    try {
      const observation = await runZip(zip.cwd, record.review, {
        ...channel,
        cancel() {
          // A runner rejection cancels concurrent host reads. Their aborts
          // must not mask that stop. A prior host refusal still takes priority.
          stopped = true;
          channel.cancel();
        },
        async read(key) {
          try { return await channel.read(key); }
          catch (error) {
            if (!stopped || error.name !== 'AbortError') refusal ??= error;
            throw error;
          }
        },
      }, options);
      assert.equal(observation, record.observation);
      const result = channel.finish();
      assert.deepEqual(result.commitments, record.commitments);
      assert.deepEqual(result.publicRecord, record.publicRecord);
      return result.publicRecord;
    } catch (error) { throw refusal ?? error; }
    finally { host.cancel(); }
  };
}
