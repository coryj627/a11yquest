// Run only with an explicitly selected, trusted local production build.
import assert from 'node:assert/strict';
import { execFileSync, fork } from 'node:child_process';
import { once } from 'node:events';
import { cpSync, symlinkSync, writeFileSync } from 'node:fs';
import { join, dirname, basename } from 'node:path';
import test from 'node:test';
import { chromium } from '../ilts-04/node_modules/@playwright/test/index.mjs';
import { extract, temporary } from '../playwright/zip.mjs';
import { inventory as buildFiles, digest } from './deployed-assets.mjs';
import { comparisonBundle } from './application-guest.mjs';
import { fingerprint } from './application-runtime.mjs';
import { measure, validate, compareGuest, comparisonPlan } from './comparison-browser.mjs';

const build = process.env.A11YQUEST_COMPARISON_BUILD;
async function withSite(t, visit) {
  assert.equal(basename(build), '.next');
  const cwd = temporary(t);
  for (const entry of ['package.json', 'public/assets/images/gallery', '.next']) {
    cpSync(join(dirname(build), entry), join(cwd, entry), {
      recursive: true, filter: file => file !== join(build, 'cache'),
    });
  }
  symlinkSync(join(dirname(build), 'node_modules'), join(cwd, 'node_modules'), 'dir');
  const child = fork(new URL('./comparison-site.mjs', import.meta.url), [], {
    cwd, execArgv: [], env: { PATH: process.env.PATH, HOME: cwd, NEXT_TELEMETRY_DISABLED: '1', NODE_ENV: 'production' },
  });
  try {
    const [origin] = await once(child, 'message', { signal: AbortSignal.timeout(15000) });
    assert(/^http:\/\/127\.0\.0\.1:\d+$/.test(origin));
    return await visit(origin);
  } finally {
    // No reference server remains available to the guest or extracted ZIP.
    if (child.exitCode === null && !child.signalCode) {
      const exit = once(child, 'exit', { signal: AbortSignal.timeout(5000) });
      if (child.connected) child.disconnect();
      await exit;
    }
    assert.equal(child.exitCode, 0);
  }
}

async function capture(request, identity) {
  const response = await request.response();
  assert.equal(response.status(), 200);
  const all = await response.allHeaders();
  assert(!all['set-cookie'] && !all.location);
  const headers = {};
  for (const name of ['content-type', 'x-nextjs-prerender', 'x-nextjs-postponed', 'content-security-policy',
    'content-disposition', 'x-content-type-options', 'vary', 'cache-control']) {
    if (all[name]) headers[name] = all[name];
  }
  // Chromium exposes the duplicated prerender field as a comma list.
  if (headers['x-nextjs-prerender'] === '1\n1') headers['x-nextjs-prerender'] = '1, 1';
  const row = { request: identity, headers, data: (await response.body()).toString('base64') };
  validate(row);
  return row;
}

async function baseline(t, input) {
  const { document, binding, files } = buildFiles(build, { destination: '/blog' });
  const hints = [...document.toString().matchAll(/<link [^>]*href="(https:\/\/[^"]+)"/g)];
  assert.equal(hints.length, 1);
  const external = digest(hints[0][1]);
  return withSite(t, async origin => {
    const browser = await chromium.launch({ args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'] });
    try {
      const page = await browser.newPage({ serviceWorkers: 'block', acceptDownloads: false,
        viewport: { width: 1280, height: 800 } });
      const { responses, evidence } = await measure(page, origin, external, input, {
        capture, deliver: route => route.continue(),
      });
      for (const { request, data } of responses) {
        const bytes = Buffer.from(data, 'base64');
        if (request.type === 'document') assert(bytes.equals(document));
        if (['script', 'stylesheet'].includes(request.type)) assert.equal(digest(bytes), files.get(request.path));
      }
      return { app: { binding, external, responses }, evidence };
    } finally { await browser.close(); }
  });
}

// Compare observed differences explicitly. Do not turn geometry changes into
// a match by rounding them away or treating all fonts as interchangeable.
function compare(t, reference, guest) {
  assert.deepEqual(guest.tabs, reference.tabs);
  if (guest.tabs.length) t.diagnostic(JSON.stringify(guest.tabs));
  const keyboard = reference.input === 'keyboard';
  for (const result of [reference, guest]) {
    assert.equal(result.input, reference.input);
    assert.equal(result.tabs.length, keyboard ? 4 : 0);
    assert.equal(result.home.images.length, 3);
    assert.equal(result.before.focusVisible, keyboard);
    assert.equal(result.after.focus, true);
    assert.equal(result.after.focusVisible, keyboard);
    if (keyboard) {
      assert.match(result.before.link.outline[0], /^3px solid /);
      assert.deepEqual(result.after.link.outline, result.before.link.outline);
    }
  }
  for (const stage of ['home', 'before', 'after']) {
    const values = [reference, guest].map(result => structuredClone(result[stage]));
    const layout = values.map(value => {
      const { clientWidth, fonts } = value;
      delete value.clientWidth;
      delete value.fonts;
      const boxes = {};
      for (const key of ['banner', 'link', 'heading']) {
        boxes[key] = value[key].box;
        const [x, y, width, height] = boxes[key];
        assert(x >= 0 && y >= 0 && width > 0 && height > 0 && x + width <= clientWidth && y + height <= 800);
        delete value[key].box;
      }
      return { clientWidth, fonts, boxes };
    });
    // Includes text, actual fonts used for the link and heading, paints,
    // focus indicators, image decoding, active control and current page.
    assert.deepEqual(values[1], values[0]);
    if (stage !== 'before') t.diagnostic(JSON.stringify({ stage, layout }));
  }
}

async function replay(t, app, journey) {
  const zip = comparisonBundle(journey);
  const { cwd, contents } = await extract(t, () => zip, zip);
  for (const excluded of ['route.continue(', 'comparison-site.mjs', 'createServer(', 'node:https', build,
    app.responses.find(row => row.request.type === 'document').data.slice(0, 96)]) {
    assert.equal(contents.includes(excluded), false);
  }
  const { PATH, HOME, TMPDIR, A11YQUEST_TEST_SECCOMP } = process.env;
  const options = { cwd, env: { PATH, HOME, TMPDIR, A11YQUEST_TEST_SECCOMP }, encoding: 'utf8', stdio: 'pipe', timeout: 45000 };
  execFileSync('npm', ['ci', '--ignore-scripts', '--offline', '--no-audit', '--no-fund'], options);
  const file = join(temporary(t), 'fresh.json');
  const run = (...args) => execFileSync(process.execPath, ['references/evaluation/comparison-replay.mjs', ...args], options);
  const launch = () => run('--allow-once', zip.review, file);
  assert.throws(() => run(), /stopped at review/);
  assert.throws(() => run('--allow-once', 'stale', file), /stopped at review/);
  const changed = structuredClone(app);
  changed.responses.find(item => item.request.type === 'script').data = Buffer.from('void 0').toString('base64');
  writeFileSync(file, JSON.stringify(changed), { mode: 0o600 });
  assert.throws(launch, /stopped at inventory/);
  writeFileSync(file, JSON.stringify(app));
  assert.deepEqual(JSON.parse(launch()), { verified: journey.plan.input, responses: 31 });
}

for (const input of ['keyboard', 'click']) {
  test('compare Home to Blog including independent ZIP by ' + input, { skip: !build, timeout: 120000 }, async t => {
    const first = await baseline(t, input);
    const plan = comparisonPlan(first.app, input);
    const evidence = await compareGuest(chromium, first.app, plan);
    compare(t, first.evidence, evidence);
    const journey = { plan, observation: fingerprint(evidence) };
    const fresh = await baseline(t, input);
    assert.equal(fingerprint(fresh.app), plan.digest);
    assert.deepEqual(fresh.evidence, first.evidence);
    await replay(t, fresh.app, journey);

    if (input === 'keyboard') {
      t.diagnostic('Separate scrollbar diagnostic');
      const diagnostic = await compareGuest(chromium, first.app, plan, true);
      compare(t, first.evidence, diagnostic);
      assert.equal(diagnostic.before.clientWidth, first.evidence.before.clientWidth);
    }
  });
}

test('independent stops in disposable copies only', { skip: !build, timeout: 60000 }, async t => {
  const { app } = await baseline(t, 'keyboard');
  const plan = comparisonPlan(app, 'keyboard');
  await assert.rejects(compareGuest(chromium, app, { ...plan, path: '/shop' }));
  await assert.rejects(compareGuest(chromium, app, { ...plan, input: 'other' }));

  // Give each control its own new inventory fingerprint to reach the
  // browser policy. These changes never reach the ordinary browser or disk.
  for (const [name, script, reason] of [
    ['write', "fetch('/blog', { method: 'POST', body: 'example' });", /Refused fetch/],
    ['new dependency', "import('/_next/static/chunks/unknown.js');", /Refused script/],
    ['unexpected history', "history.pushState({}, '', '/stats');", /Unexpected (history|frame)/],
    ['second origin', "fetch('https://other.example.org/');", /Refused fetch/],
  ]) {
    await t.test(name, async () => {
      const altered = structuredClone(app);
      const row = altered.responses.find(item => item.request.type === 'document');
      row.data = Buffer.concat([Buffer.from(row.data, 'base64'), Buffer.from('<script>' + script + '</script>')]).toString('base64');
      await assert.rejects(compareGuest(chromium, altered, comparisonPlan(altered, 'keyboard')), reason);
    });
  }
  const missing = structuredClone(app);
  missing.responses.find(item => item.request.type === 'font').request.path += 'x';
  await assert.rejects(compareGuest(chromium, missing, comparisonPlan(missing, 'keyboard')), /Refused font/);
});
