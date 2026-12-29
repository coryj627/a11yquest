// Shared first-visit and independent replay checks for the local labs.
import assert from 'node:assert/strict';
import { chromium } from '../ilts-04/node_modules/@playwright/test/index.mjs';
import { fingerprint } from './application-runtime.mjs';
import { withSite } from './comparison-host.mjs';
import { visit } from './on-demand-guest.mjs';
import { observed, prepareZip } from './on-demand-lab.mjs';
import { offline } from './public-host-lab.mjs';
import { exploration, replay } from './untrusted-visit.mjs';

export async function run(t, site, grant, operate) {
  return offline(parser => withSite(t, site, async (origin, child) => {
    const controller = new AbortController();
    child.once('exit', () => controller.abort());
    try {
      return await grant(parser, Number(new URL(origin).port), controller.signal, operate);
    } finally {
      controller.abort();
      await assert.rejects(grant(), /Expired grant/);
    }
  }));
}

export async function explore(t, site, height, input, { wrap = channel => channel, inspect, task, observeReturn } = {}) {
  let evidence, requests;
  const journey = await observed(undefined, () =>
    run(t, site, exploration(input, height, task, observeReturn), async (plan, scope, channel) => {
      evidence = await visit(chromium, plan, scope, wrap(channel));
      return fingerprint(evidence);
    }), reads => {
      requests = reads.map(read => read.url);
      inspect?.(requests);
    });
  return { journey, evidence, requests };
}

export async function verifyZip(t, site, journey) {
  const zip = await prepareZip(t, journey);
  assert.throws(() => replay(structuredClone(journey), zip), /Unknown review/);
  assert.throws(() => replay(journey, { ...zip, review: 'changed' }), /Unknown review/);
  assert.throws(() => replay(journey, { ...zip }), /Unknown review/);
  const receipt = journey.receipts.pop();
  assert.throws(() => replay(journey, zip), /Unknown review/);
  journey.receipts.push(receipt);
  const fresh = await observed(undefined, () => run(t, site, replay(journey, zip)));
  assert.deepEqual(fresh, { receipts: journey.receipts, stages: journey.stages,
    ...(journey.returnLink && { returnLink: journey.returnLink }) });
  return zip;
}
