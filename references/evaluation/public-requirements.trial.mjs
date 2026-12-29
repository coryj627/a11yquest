// #382. The reference and scorer retain the original trusted deployment.
// Only the isolated controller makes a public prediction, before the host
// returns its required keys or permits the held router requests.
import assert from 'node:assert/strict';
import { constants, copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { chromium } from '../ilts-04/node_modules/@playwright/test/index.mjs';
import { fingerprint } from './application-runtime.mjs';
import { copyBuild } from './comparison-host.mjs';
import { segmentChunks } from './dependency-records.mjs';
import { approve, deployment } from './on-demand-broker.mjs';
import { visit } from './on-demand-guest.mjs';
import { observed, prepareZip, runZip } from './on-demand-lab.mjs';

const build = process.env.A11YQUEST_COMPARISON_BUILD;
const options = { skip: !build, timeout: 60000 };

test('strict public evidence stops before router dispatch or interaction', options, async t => {
  const owner = await deployment(build, 800, 'strict');
  const grant = approve(owner, 'keyboard');
  let held, stopped;
  await assert.rejects(observed(undefined, () => grant(t, async (session, plan) => {
    try {
      const result = await visit(chromium, plan, owner.scope, {
        ...session,
        predict(links) {
          held = session.stats.reads;
          return session.predict(links);
        },
      });
      return fingerprint(result);
    } finally { stopped = session.stats.reads; }
  }), reads => {
    assert.equal(reads.length, held);
    assert(reads.every(read => !read.headers.includes('rsc')));
  }), /Insufficient public evidence/);
  assert(held && held === stopped);
  t.diagnostic(JSON.stringify({ held, stopped }));
  await assert.rejects(grant(t), /Expired grant/);
});

async function compare(t, site, input, height) {
  const owner = await deployment(site, height, 'compare');
  const explore = approve(owner, input);
  let report, changedObservation;
  const journey = await observed(undefined, () => explore(t, async (session, plan) => {
    const result = await visit(chromium, plan, owner.scope, session);
    report = result.publicComparison;
    const altered = structuredClone(result);
    altered.publicComparison.stages[0].predicted = '0'.repeat(64);
    changedObservation = fingerprint(altered);
    assert.equal(result.after.focus, true);
    assert.equal(result.after.focusVisible, input === 'keyboard');
    if (input === 'keyboard') {
      assert.deepEqual(result.tabs.map(tab => tab.name), ['Skip to main content', 'ILoveThunderStorms', 'Home', 'Blog']);
      assert.deepEqual(result.before.link.outline, result.after.link.outline);
    }
    return fingerprint(result);
  }));
  const [home, blog] = report.stages;
  const [startLinks, endLinks] = journey.stages.map(links => links.length);
  assert(!home.exact && !blog.exact);
  assert.deepEqual(home.extra, {});
  assert.equal(home.matched.tree, startLinks);
  assert.equal(home.matched.page, startLinks);
  assert(report.held > 0 && report.held === home.missing && report.tagged === report.held && !report.named);
  assert.equal(blog.matched.script, home.matched.script + report.held);
  const articles = endLinks - startLinks;
  assert(articles > 0);
  assert.deepEqual(blog.additional, {
    matched: { tree: articles }, extra: { page: articles }, missing: articles, exact: false,
  });
  t.diagnostic(JSON.stringify({ input, height, reads: journey.receipts.length, ...report }));
  const { cwd, review } = await prepareZip(t, journey);
  const fresh = await deployment(site, height, 'compare');
  const replay = approve(fresh, input, journey);
  const repeated = await observed(journey.receipts.length, () =>
    replay(t, session => runZip(cwd, review, session)));
  assert.deepEqual(repeated, journey);
  await assert.rejects(replay(t), /Expired grant/);
  if (site === build && height === 800 && input === 'keyboard') {
    // Change only the expected forecast. Even identical verified responses
    // and a successful interaction cannot make this ZIP return success.
    const changed = { ...journey, observation: changedObservation };
    const invalid = await prepareZip(t, changed);
    const grant = approve(fresh, input, changed);
    await assert.rejects(observed(journey.receipts.length, () =>
      grant(t, session => runZip(invalid.cwd, invalid.review, session))), /ZIP stopped/);
    const strict = await deployment(site, height, 'strict');
    assert.throws(() => approve(strict, input, journey));
  }
  return { report, journey };
}

// Change one module's public address only in the router's response. The
// copy has identical startup HTML, scripts, stylesheet and link layout.
// Only a later DOM observation can reveal the new address to the predictor.
function alternate(t) {
  const copy = join(copyBuild(t, build), '.next');
  const segment = name => join(copy, 'server/app', name + '.segments', name === 'index' ? '' : name, '__PAGE__.segment.rsc');
  const old = readFileSync(segment('shop'));
  const changes = segmentChunks(old).difference(segmentChunks(readFileSync(segment('index'))));
  assert.equal(changes.size, 1);
  const [path] = changes;
  const replacement = path.replace(/[^/]+\.js$/, name => 'z' + name.slice(1));
  assert.notEqual(path, replacement);
  const original = old.toString();
  const changed = original.replaceAll(path, replacement);
  assert(!changed.includes(path) && segmentChunks(Buffer.from(changed)).has(replacement));
  copyFileSync(join(copy, path.slice('/_next/'.length)), join(copy, replacement.slice('/_next/'.length)),
    constants.COPYFILE_EXCL);
  writeFileSync(segment('shop'), changed);
  return copy;
}

test('identical public inputs can require different scripts on fresh visits and ZIPs', options, async t => {
  const original = await compare(t, build, 'keyboard', 800);
  const site = alternate(t);
  const changed = await compare(t, site, 'keyboard', 800);
  assert.deepEqual(original.report.stages[0], changed.report.stages[0]);
  assert.notEqual(original.report.stages[1].inputs, changed.report.stages[1].inputs);
  const keys = result => new Set(new Map(result.journey.receipts).keys());
  assert.equal(keys(original).difference(keys(changed)).size, 1);
  assert.equal(keys(changed).difference(keys(original)).size, 1);
  const other = await deployment(site, 800, 'compare');
  assert.throws(() => approve(other, 'keyboard', original.journey));
});

for (const [input, height] of [['click', 800], ['keyboard', 600], ['click', 600]]) {
  test('compare public requirements by ' + input + ' at ' + height + ' and replay', options, async t => {
    await compare(t, build, input, height);
  });
}
