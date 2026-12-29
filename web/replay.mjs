// This file also ships in the reviewed export. No shell or model is involved.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { hash, randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { promisify } from 'node:util';

const read = name => readFileSync(new URL(name, import.meta.url));
const save = (name, data) => writeFileSync(new URL(name, import.meta.url), JSON.stringify(data),
  { mode: 0o600, flag: 'wx' });

if (import.meta.main) {
  const [, , option, target, ...extra] = process.argv;
/* simulation */  if (option === '--allow-once') assert(extra.shift() === '--simulate-cart', 'Authorize only an isolated cart simulation.');
  assert(option === '--allow-once' && ['browser', 'reader'].includes(target) && !extra.length,
    'Review README.txt and authorize one visit to run a test.');
  const manifest = JSON.parse(read('replay.json'));
  const { files, plan, reader } = manifest;
  for (const [name, digest] of Object.entries(files)) assert.equal(hash('sha256', read(name)), digest);
/* article */  assert(target === 'browser' && !reader && plan.guestPolicy === 1 && plan.articlePolicy === 1);
/* article */  assert(files['coverage.json'] && files['journey.spec.mjs'] && plan.steps.length === 2);
/* article */  assert.deepEqual(plan.coverage, /* RESTRICTION */);
/* article */  assert.deepEqual(JSON.parse(read('coverage.json')), { reviewKey: plan.reviewKey, coverage: plan.coverage });
/* article */  assert(read('journey.spec.mjs').includes('const plan = ' + JSON.stringify(plan, null, 2) + ';'));
/* article */  console.error('Limited coverage.', plan.coverage.notice);
  const id = randomUUID();
  const scope = { id, scriptSha256: files['journey.spec.mjs'], environment: plan.environment,
    project: plan.project, account: plan.account, signIn: plan.account ? true : undefined,
    origin: new URL(plan.start).origin, lowRisk: plan.steps.map(step => step.path) };
  const folder = new URL('runs/', import.meta.url);
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  if (target === 'reader') {
    assert(reader && !plan.account);
    save('runs/' + id + '.used', { ...scope, target, files });
    const { runReader } = await import('./reader.mjs');
    const result = await runReader(plan, reader);
    save('runs/' + id + '.json', result);
    console.log(result.outcome, result.confirmed, 'confirmed. Keep runs private.');
  } else {
    const file = 'runs/' + id + '.scope';
    save(file, scope);
    const prior = new Set(readdirSync(folder));
    const cli = createRequire(import.meta.url).resolve('@playwright/test/cli');
    const { PATH, HOME, USERPROFILE, TMPDIR, TEMP, SystemRoot, PLAYWRIGHT_BROWSERS_PATH, A11YQUEST_BINDINGS } = process.env;
    let exit = 0;
    try {
      await promisify(execFile)(process.execPath, [cli, 'test', 'journey.spec.mjs', '--retries=0',
        '--workers=1', '--reporter=line', '--output=runs/diagnostics-' + id],
      { cwd: import.meta.dirname, timeout: 65000, env: { PATH, HOME, USERPROFILE, TMPDIR, TEMP, SystemRoot,
        PLAYWRIGHT_BROWSERS_PATH, A11YQUEST_BINDINGS: plan.account ? A11YQUEST_BINDINGS : undefined,
        A11YQUEST_SCOPE: join(import.meta.dirname, file), A11YQUEST_RUN: hash('sha256', read(file)) } });
    } catch { exit = 1; }
    const results = readdirSync(folder).filter(f => f.endsWith('.json') && !prior.has(f));
    assert.equal(results.length, 1, 'Missing or conflicting evidence. Check setup before another visit.');
    const bytes = read('runs/' + results[0]);
    assert.equal(hash('sha256', bytes) + '.json', results[0]);
    const result = JSON.parse(bytes);
    assert.equal(result.scriptSha256, scope.scriptSha256);
    assert.equal(result.reviewKey, plan.reviewKey);
    assert.equal(result.authorizedSteps, plan.steps.length);
    assert.deepEqual(result.unassisted.confirmed, scope.lowRisk.slice(0, result.unassisted.confirmed.length));
    const completed = result.unassisted.outcome === 'completed';
/* article */    assert.deepEqual(result.coverage, plan.coverage);
/* article */    assert(['limited', 'indeterminate'].includes(result.unassisted.outcome));
/* article */    if (completed) assert(result.requests === 3 && result.anchorNavigations === 2 &&
/* article */      !result.blockedRequests && result.commandCount === 3);
    assert.equal(completed, exit === 0);
    if (completed) assert.deepEqual(result.unassisted.confirmed, scope.lowRisk);
    save('runs/' + id + '.receipt', { result: results[0], exit });
    console.log(result.unassisted.outcome, result.unassisted.confirmed.length, 'confirmed. Keep runs private.');
    process.exitCode = exit;
  }
}
