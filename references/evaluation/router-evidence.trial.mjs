// #384. The operator checks the local deployment independently. The fresh
// controller receives a digest of each requirement set, never a key list.
import assert from 'node:assert/strict';
import test from 'node:test';
import { chromium } from '../ilts-04/node_modules/@playwright/test/index.mjs';
import { fingerprint } from './application-runtime.mjs';
import { approve, deployment } from './on-demand-broker.mjs';
import { visit } from './on-demand-guest.mjs';
import { routeRecord } from './router-evidence.mjs';
import { routerKey } from './public-requirements.mjs';
import { alternate, observed, prepareZip, runZip } from './on-demand-lab.mjs';

const build = process.env.A11YQUEST_COMPARISON_BUILD;
const options = { skip: !build, timeout: 60000 };

async function exercise(t, site, input, height) {
  const owner = await deployment(site, height, 'router');
  const grant = approve(owner, input);
  let report;
  const journey = await observed(undefined, () => grant(t, async (session, plan) => {
    const result = await visit(chromium, plan, owner.scope, session);
    report = result.publicComparison;
    assert(result.after.focus);
    assert.equal(result.after.focusVisible, input === 'keyboard');
    if (input === 'keyboard') {
      assert.deepEqual(result.tabs.map(tab => tab.name), ['Skip to main content', 'ILoveThunderStorms', 'Home', 'Blog']);
      assert.deepEqual(result.before.link.outline, result.after.link.outline);
    }
    return fingerprint(result);
  }));
  const [home, blog] = report.stages;
  const [links, destination] = journey.stages;
  assert.equal(home.trees, links.length);
  assert.equal(home.pages, home.trees);
  assert.equal(blog.pages, blog.trees);
  assert.equal(blog.resources - home.resources, blog.trees + blog.pages + blog.scripts);
  assert.equal(blog.trees, destination.length - links.length);
  assert(home.scripts > 0 && home.scripts === report.held && report.tagged === report.held);
  assert.equal(blog.resources, journey.receipts.length);
  assert.equal(blog.predicted, fingerprint(journey.receipts.map(([key]) => key).sort()));
  t.diagnostic(JSON.stringify({ input, height, ...report }));
  const { cwd, review } = await prepareZip(t, journey);
  const fresh = await deployment(site, height, 'router');
  const replay = approve(fresh, input, journey);
  const result = await observed(journey.receipts.length, () => replay(t, session => runZip(cwd, review, session)));
  assert.deepEqual(result, journey);
  await assert.rejects(replay(t), /Expired grant/);
  return { journey, report, fresh, cwd, review };
}

const target = routerKey('/', '/blog', '/_tree');
function noDependentPage(reads) {
  assert.equal(reads.filter(row => row.url.startsWith('/blog?')).length, 1);
}

test('same starting evidence, different script discovered before dispatch in each guest and ZIP', options, async t => {
  const original = await exercise(t, build, 'keyboard', 800);
  const changed = await exercise(t, alternate(t), 'keyboard', 800);
  const a = original.report.stages[0], b = changed.report.stages[0];
  assert.equal(a.inputs, b.inputs);
  assert.equal(a.initial, b.initial);
  assert.notEqual(a.dependencies, b.dependencies);
  assert.notEqual(a.predicted, b.predicted);
  const keys = result => new Set(new Map(result.journey.receipts).keys());
  assert.equal(keys(original).difference(keys(changed)).size, 1);
  assert.equal(keys(changed).difference(keys(original)).size, 1);
  assert.throws(() => approve(changed.fresh, 'keyboard', original.journey));
  const priorMode = await deployment(build, 800, 'compare');
  assert.throws(() => approve(priorMode, 'keyboard', original.journey));

  // Alter a verified tree in transit. Even with a valid host-side receipt,
  // the extracted controller must reject it before the dependent page read.
  let altered = false;
  const grant = approve(original.fresh, 'keyboard', original.journey);
  await assert.rejects(observed(undefined, () => grant(t, session =>
    runZip(original.cwd, original.review, session, {
      alter(response, key) {
        if (key !== target) return;
        altered = true;
        response.data = Buffer.from('0:{}\\n').toString('base64');
      },
    })), noDependentPage), /ZIP stopped/);
  assert(altered);
  await assert.rejects(grant(t), /Expired grant/);
});

for (const [input, height] of [['click', 800], ['keyboard', 600], ['click', 600]]) {
  test('derive dependencies and replay by ' + input + ' at ' + height, options, async t => {
    await exercise(t, build, input, height);
  });
}

test('a misdirected tree stops the original before its page read', options, async t => {
  const owner = await deployment(build, 800, 'router');
  const grant = approve(owner, 'keyboard');
  let altered = false;
  await assert.rejects(observed(undefined, () => grant(t, async (session, plan) => {
    const result = await visit(chromium, plan, owner.scope, {
      ...session,
      async read(key) {
        const response = await session.read(key);
        if (key === target) {
          const original = Buffer.from(response.data, 'base64').toString();
          const wrong = original.replace('"s":"blog"', '"s":"other"');
          altered = original !== wrong;
          response.data = Buffer.from(wrong).toString('base64');
        }
        return response;
      },
    });
    return fingerprint(result);
  }), noDependentPage), /Refused fetch/);
  assert(altered);
});

test('two matching public references cannot grant a host read', options, async t => {
  const owner = await deployment(build, 800, 'router');
  const grant = approve(owner, 'keyboard');
  const victim = routerKey('/', '/shop', '/shop/__PAGE__');
  const unknown = '/_next/static/chunks/unapproved.js';
  const keyOf = path => fingerprint({ source: '/', path, type: 'script' });
  const verified = new Set();
  let altered = false, denied = false;
  await assert.rejects(observed(undefined, () => grant(t, async (session, plan) => {
    const result = await visit(chromium, plan, owner.scope, {
      ...session,
      async read(key) {
        if (key === keyOf(unknown)) {
          assert(altered);
          await assert.rejects(session.read(key), /Outside grant/);
          denied = true;
          throw Error('Refused substitution');
        }
        const response = await session.read(key);
        verified.add(key);
        if (key === victim) {
          const bytes = Buffer.from(response.data, 'base64');
          const { declarations } = routeRecord(bytes, '/shop', true);
          const additions = [...declarations].filter(src => !verified.has(keyOf(src)));
          assert.equal(additions.length, 1);
          const changed = bytes.toString().replaceAll(additions[0], unknown);
          response.data = Buffer.from(changed).toString('base64');
          altered = true;
        }
        return response;
      },
    });
    return fingerprint(result);
  }), reads => assert(!reads.some(read => read.url === unknown))), /Refused script/);
  assert(denied);
});

test('a changed commitment stops before the Blog transition', options, async t => {
  const owner = await deployment(build, 800, 'router');
  let arrived = false;
  await assert.rejects(approve(owner, 'click')(t, async (session, plan) => {
    const result = await visit(chromium, plan, owner.scope, {
      ...session,
      predict(links) {
        const digest = session.predict(links);
        assert.match(digest, /^[a-f0-9]{64}$/);
        return '0'.repeat(64);
      },
      arrive() { arrived = true; session.arrive(); },
    });
    return fingerprint(result);
  }), /Independent requirements differ/);
  assert.equal(arrived, false);
});
