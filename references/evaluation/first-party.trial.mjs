// #390. Change only the fixture and the requested link. No training visit,
// request counts or site-specific resource inputs in either direction.
import assert from 'node:assert/strict';
import test from 'node:test';
import { explore, run, verifyZip } from './first-visit-lab.mjs';
import { observed } from './on-demand-lab.mjs';
import { replay } from './untrusted-visit.mjs';

const counter = process.env.A11YQUEST_CONTEXT_BUILD;
const build = counter || process.env.A11YQUEST_COMPARISON_BUILD;
const task = counter
  ? { path: '/about', label: 'About', heading: 'ABOUT', header: false }
  : { path: '/blog', label: 'Blog', heading: 'All blog posts', header: true };

for (const [height, input] of [[800, 'keyboard'], [800, 'click'], [600, 'keyboard'], [600, 'click']]) {
  test(task.label + ' at ' + height + ' by ' + input, { skip: !build, timeout: 90000 }, async t => {
    let stage = 'startup';
    const { journey, evidence, requests } = await explore(t, build, height, input, {
      task,
      wrap(channel) {
        return {
          ...channel,
          predict(links) {
            stage = 'predict ' + stage;
            return channel.predict(links);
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
    assert.equal(evidence.before.focusVisible, input === 'keyboard');
    if (input === 'keyboard') assert.equal(evidence.tabs.at(-1).name, task.label);
    assert.equal(evidence.after.mainHeading, task.heading);
    assert.equal(requests.length, stages[1].resources);
    assert.deepEqual(journey.scope.task, task);
    t.diagnostic(JSON.stringify({ height, input, stages: stages.map(s => s.resources),
      scripts: requests.filter(path => path.endsWith('.js')).length,
      styles: requests.filter(path => path.endsWith('.css')).length,
      prefetches: requests.filter(path => path.includes('?_rsc=')).length,
      refusal: Boolean(journey.scope.external), tabs: evidence.tabs.length }));
    const zip = await verifyZip(t, build, journey);
    const original = journey.plan.path;
    journey.plan.path = '/other';
    assert.throws(() => replay(journey, zip), /Unknown review/);
    journey.plan.path = original;

    // Change bytes in transit after host verification, leaving the site alone.
    if (height === 800 && input === 'keyboard') {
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
