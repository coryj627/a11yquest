// #388. Lab only. The harness supplies an isolated parser and a disposable
// loopback server. No inventory, file pins or server paths enter exploration.
import assert from 'node:assert/strict';
import { fingerprint } from './application-runtime.mjs';
import { comparisonPlan } from './comparison-browser.mjs';
import { firstPartyTask } from './first-party.mjs';
import { localRead, oneVisit } from './on-demand-broker.mjs';
import { publicHost } from './public-host.mjs';
import { pinnedGrant } from './public-host-lab.mjs';

// Only the operator's in-memory record can authorize a subsequent comparison.
// It establishes what ran on first contact, never the authenticity of a build.
const completed = new WeakMap();

export function exploration(input, height, requested, observeReturn = false) {
  assert(typeof observeReturn === 'boolean' && (!observeReturn || requested));
  const clientReturn = observeReturn ? { input, height } : undefined;
  const task = requested === undefined ? undefined : firstPartyTask(requested);
  assert(['keyboard', 'click'].includes(input) && [600, 800].includes(height));
  const spend = oneVisit();
  return async (parser, port, signal, run) => {
    spend();
    const host = publicHost(parser, localRead.bind(null, port), undefined, signal, task, clientReturn);
    try {
      // Read the document once inside this grant. Its external hint can
      // identify a required refusal only. It never authorizes a host read.
      const document = await host.read(host.document);
      const scope = Object.freeze({ firstVisit: 'untrusted-v1', height, study: 'router', external: host.external,
        ...(task && { task }), ...(observeReturn && { observeReturn }) });
      const plan = comparisonPlan(scope, input);
      const commitments = [];
      let started = false, arrived = false;
      const observation = await run(structuredClone(plan), scope, {
        read(key) {
          if (!started) {
            assert.equal(key, host.document);
            started = true;
            return document;
          }
          return host.read(key);
        },
        async predict(links, proof) {
          assert(started);
          if (proof !== undefined) await host.verifyReturn(links, proof);
          host.predict(links);
          return fingerprint([...host.required()].sort());
        },
        confirm(destination, delivered) {
          assert(destination === arrived && commitments.length === Number(arrived));
          const proof = host.checkpoint();
          assert.equal(proof.receipts, delivered, 'Delivery differs from recorded responses');
          commitments.push(proof.required);
          return proof.required;
        },
        arrive() {
          assert(!arrived && commitments.length === 1);
          host.arrive();
          arrived = true;
        },
        cancel: host.cancel,
      });
      assert(arrived && commitments.length === 2);
      assert.match(observation, /^[a-f0-9]{64}$/);
      const publicRecord = host.finish();
      const journey = { plan, scope, ...publicRecord, observation };
      completed.set(journey, structuredClone({
        review: fingerprint(journey), publicRecord, commitments, external: scope.external, observation, task, clientReturn,
      }));
      return journey;
    } finally { host.cancel(); }
  };
}

export function replay(journey, zip, options) {
  return pinnedGrant(completed.get(journey), journey, zip, options);
}
