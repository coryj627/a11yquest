// #386. Local owner server only. The trusted broker independently approves
// every byte that can reach an executing guest. Detached reads stay inert.
import assert from 'node:assert/strict';
import { appendFileSync, lstatSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { chromium } from '../ilts-04/node_modules/@playwright/test/index.mjs';
import { fingerprint } from './application-runtime.mjs';
import { copyBuild, withSite } from './comparison-host.mjs';
import { approve, deployment, localRead } from './on-demand-broker.mjs';
import { visit } from './on-demand-guest.mjs';
import { alternate, observed, prepareZip, runZip } from './on-demand-lab.mjs';
import { checked, offline, pinnedGrant } from './public-host-lab.mjs';
import { publicHost } from './public-host.mjs';

const build = process.env.A11YQUEST_COMPARISON_BUILD;
const options = { skip: !build, timeout: 90000 };

// This reader receives only an operator-owned local socket and the two
// rendered link observations. Derive every other request from scratch.
async function detached(t, site, parser, stages, prior, record) {
  return withSite(t, site, async origin => {
    const port = Number(new URL(origin).port);
    const host = publicHost(parser, (entry, signal, reserve) => {
      record?.(entry.request);
      return localRead(port, entry, signal, reserve);
    }, prior);
    const done = new Set();
    async function drain() {
      while (true) {
        const work = [...host.required().difference(done)];
        if (!work.length) break;
        for (const key of work.reverse()) {
          await host.read(key);
          done.add(key);
        }
      }
    }
    try {
      await drain();
      host.predict(stages[0]);
      await drain();
      host.arrive();
      host.predict(stages[1]);
      await drain();
      return host.finish();
    } finally { host.cancel(); }
  });
}

// Only a completed dual verification can establish this operator record.
// A ZIP, its journey JSON or a public-only observation cannot establish it.
const verified = new WeakMap();

async function paired(t, site, parser, height, input, previous, zip) {
  const owner = await deployment(site, height, 'router');
  const grant = approve(owner, input, previous?.journey);
  let result;
  const journey = await observed(undefined, () => grant(t, async (reference, plan) => {
    const host = publicHost(parser, async ({ request }, signal, reserve) => {
      signal.throwIfAborted();
      const response = await reference.read(fingerprint(request));
      reserve(Buffer.from(response.data, 'base64').length);
      return response;
    }, previous?.publicRecord);
    const channel = checked(host, owner.scope.external, reference);
    try {
      const observation = zip ? await runZip(zip.cwd, zip.review, channel) :
        fingerprint(await visit(chromium, plan, owner.scope, channel));
      result = channel.finish();
      return observation;
    } finally { host.cancel(); }
  }));
  assert.deepEqual(result.publicRecord, { receipts: journey.receipts, stages: journey.stages });
  await assert.rejects(grant(t), /Expired grant/);
  if (!previous) verified.set(journey, structuredClone({
    ...result, review: fingerprint(journey), external: owner.scope.external, observation: journey.observation,
  }));
  return { journey, ...result };
}

function pinned(journey, zip) {
  return pinnedGrant(verified.get(journey), journey, zip);
}

async function replayAlone(t, site, journey, zip) {
  const grant = pinned(journey, zip);
  try {
    return await offline(parser => withSite(t, site, async (origin, child) => {
      const controller = new AbortController();
      child.once('exit', () => controller.abort());
      return grant(parser, Number(new URL(origin).port), controller.signal);
    }));
  } finally { await assert.rejects(grant(), /Expired grant/); }
}

async function exercise(t, site, height, input) {
  const original = await offline(parser => paired(t, site, parser, height, input));
  const zip = await prepareZip(t, original.journey);
  const fresh = await offline(parser => paired(t, site, parser, height, input, original, zip));
  assert.deepEqual(fresh, original);
  const separate = await prepareZip(t, original.journey);
  assert.throws(() => pinned(structuredClone(original.journey), separate), /Unknown review/);
  assert.throws(() => pinned(original.journey, { ...separate, review: 'different' }), /Unknown review/);
  const replay = await observed(undefined, () => replayAlone(t, site, original.journey, separate));
  assert.deepEqual(replay, original.publicRecord);
  // Supply observations only. No reference, receipt list, browser requests
  // or count is available to this separate, non-executing visit.
  const requested = [];
  const independent = await offline(parser => observed(undefined, () =>
    detached(t, site, parser, original.journey.stages, undefined, request => requested.push(request))));
  assert.deepEqual(independent, original.publicRecord);
  t.diagnostic(JSON.stringify({ input, height, resources: independent.receipts.length }));
  return { ...original, zip, requested };
}

for (const [height, input] of [[800, 'keyboard'], [800, 'click'], [600, 'keyboard'], [600, 'click']]) {
  test('two policies, fresh ZIP and detached host at ' + height + ' by ' + input, options, async t => {
    const original = await exercise(t, build, height, input);
    if (height !== 800 || input !== 'keyboard') return;
    await changeBytes(t, original);
    const variant = alternate(t);
    const replaced = await exercise(t, variant, height, input);
    const keys = result => new Set(new Map(result.publicRecord.receipts).keys());
    assert.equal(keys(original).difference(keys(replaced)).size, 1);
    assert.equal(keys(replaced).difference(keys(original)).size, 1);
    assert.deepEqual(original.publicRecord.stages, replaced.publicRecord.stages);
    const variantOwner = await deployment(variant, height, 'router');
    assert.throws(() => approve(variantOwner, input, original.journey));
    await offline(parser => assert.rejects(detached(t, variant, parser,
      original.publicRecord.stages, original.publicRecord), /Response changed/));
  });
}

// Same address and declarations, one harmless change in a disposable
// copy after the reference obtained its pins. Never execute these bytes.
async function changeBytes(t, original) {
  const site = join(copyBuild(t, build), '.next');
  const owner = await deployment(site, 800, 'router');
  const replay = approve(owner, 'keyboard', original.journey);
  const first = approve(owner, 'keyboard');
  const { stages, receipts } = original.publicRecord;
  const script = original.requested.find(request => request.type === 'script');
  const target = fingerprint(script);
  assert.match(script.path, /^\/_next\/static\/chunks\/[\w-]+\.js$/);
  const file = join(site, script.path.slice('/_next/'.length));
  assert(lstatSync(file).isFile());
  appendFileSync(file, '\n/* local comparison */\n');

  await offline(async parser => {
    const changed = await observed(undefined, () => detached(t, site, parser, stages));
    assert.deepEqual(changed.stages, stages);
    assert.deepEqual(changed.receipts.map(([key]) => key), receipts.map(([key]) => key));
    const prior = new Map(receipts);
    const different = changed.receipts.filter(([key, pin]) => prior.get(key) !== pin);
    assert.deepEqual(different.map(([key]) => key), [target]);
    await assert.rejects(detached(t, site, parser, stages, original.publicRecord), /Response changed/);
  });

  await assert.rejects(first(t, async session => {
    await session.read(fingerprint(original.requested[0]));
    await session.read(target);
  }), /Deployment changed/);
  let reached = false, released = false;
  await assert.rejects(replay(t, session => runZip(original.zip.cwd, original.zip.review, {
    ...session,
    async read(key) {
      if (key === target) reached = true;
      const response = await session.read(key);
      if (key === target) released = true;
      return response;
    },
  })), /ZIP stopped/);
  assert(reached && !released);
  await assert.rejects(replayAlone(t, site, original.journey, original.zip), /Response changed/);
}
