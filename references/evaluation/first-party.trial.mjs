// #390. Change only the fixture and the requested link. No training visit,
// request counts or site-specific resource inputs in either direction.
import assert from 'node:assert/strict';
import test from 'node:test';
import { explore, run, verifyZip } from './first-visit-lab.mjs';
import { observed } from './on-demand-lab.mjs';
import { routerKey } from './public-requirements.mjs';
import { replay } from './untrusted-visit.mjs';

// #391 explicitly opts in. Without this flag the #390 control must
// still stop on missing connected destination evidence.
const observeReturn = process.env.A11YQUEST_RETURN_EVIDENCE === '1';
const counter = process.env.A11YQUEST_CONTEXT_BUILD;
const build = counter || process.env.A11YQUEST_COMPARISON_BUILD;
const task = counter
  ? { path: '/about', label: 'About', heading: 'ABOUT', header: false }
  : { path: '/blog', label: 'Blog', heading: 'All blog posts', header: true };

for (const [height, input] of [[800, 'keyboard'], [800, 'click'], [600, 'keyboard'], [600, 'click']]) {
  test(task.label + ' at ' + height + ' by ' + input, { skip: !build, timeout: 90000 }, async t => {
    let stage = 'startup';
    const { journey, evidence, requests } = await explore(t, build, height, input, {
      task, observeReturn,
      wrap(channel) {
        return {
          ...channel,
          predict(links, proof) {
            stage = 'predict ' + stage;
            return channel.predict(links, proof);
          },
          arrive() {
            channel.arrive();
            stage = 'destination';
          },
          confirm(arrived, digest) {
            const result = channel.confirm(arrived, digest);
            stage = arrived ? 'final checks' : 'activation';
            return result;
          },
        };
      },
      inspect(paths) { t.diagnostic(stage + ' after ' + paths.length + ' GETs'); },
    });
    const { stages } = evidence.publicComparison;
    assert.equal(evidence.returnLink, journey.returnLink);
    if (journey.returnLink) {
      assert(observeReturn);
      assert.match(journey.returnLink, /^[a-f0-9]{64}$/);
    }
    assert.equal(evidence.before.focusVisible, input === 'keyboard');
    if (input === 'keyboard') assert.equal(evidence.tabs.at(-1).name, task.label);
    assert.equal(evidence.after.mainHeading, task.heading);
    assert.equal(requests.length, stages[1].resources);
    assert.deepEqual(journey.scope.task, task);
    t.diagnostic(JSON.stringify({ height, input, stages: stages.map(s => s.resources),
      scripts: requests.filter(path => path.endsWith('.js')).length,
      styles: requests.filter(path => path.endsWith('.css')).length,
      prefetches: requests.filter(path => path.includes('?_rsc=')).length,
      witnessed: Boolean(journey.returnLink), refusal: Boolean(journey.scope.external), tabs: evidence.tabs.length }));
    const zip = await verifyZip(t, build, journey);
    if (journey.returnLink) {
      const approved = journey.returnLink;
      journey.returnLink = 'changed';
      assert.throws(() => replay(journey, zip), /Unknown review/);
      journey.returnLink = approved;
    }
    const original = journey.plan.path;
    journey.plan.path = '/other';
    assert.throws(() => replay(journey, zip), /Unknown review/);
    journey.plan.path = original;

    // Change bytes in transit after host verification, leaving the site alone.
    if (height === 800 && input === 'keyboard') {
      if (journey.returnLink) {
        await t.test('substituted observation cannot authorize a background read', changedObservation);
        await t.test('the ZIP refuses a changed return tree before requesting its page', async t => {
          const tree = routerKey(task.path, '/', '/_tree');
          const child = routerKey(task.path, '/', '/__PAGE__');
          const released = new Set();
          const changed = replay(journey, zip, {
            alter(response, key) {
              released.add(key);
              if (key === tree) response.headers['cache-control'] = 'private, max-age=7';
            },
          });
          await assert.rejects(observed(journey.receipts.length - 1, () => run(t, build, changed)), /ZIP stopped/);
          assert(released.has(tree) && !released.has(child));
        });
      }
      let changed = false;
      const grant = replay(journey, zip, {
        alter(response) {
          if (!changed && response.headers['content-type'].startsWith('application/javascript')) {
            response.data = Buffer.concat([Buffer.from(response.data, 'base64'), Buffer.from('\n')]).toString('base64');
            changed = true;
          }
        },
      });
      await assert.rejects(observed(undefined, () => run(t, build, grant)), /ZIP stopped/);
      assert(changed);
    }
  });
}

// Inject a well-formed but wrong guest digest without changing the app.
// This control exercises the independent check before any return read.
async function changedObservation(t) {
  let requested, refused, requests;
  await assert.rejects(explore(t, build, 800, 'keyboard', {
    task, observeReturn,
    wrap: channel => ({
      ...channel,
      async predict(links, proof) {
        if (!proof) return channel.predict(links);
        requested = true;
        try { return await channel.predict(links, '0'.repeat(64)); }
        catch (error) { refused = error; throw error; }
      },
    }),
    inspect: paths => { requests = paths; },
  }), /Incomplete prediction/);
  assert(requested);
  assert.match(refused.message, /Independent return evidence differs/);
  assert(!requests.some(path => path.startsWith('/?')));
}
