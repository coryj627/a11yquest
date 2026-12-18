import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createInterface } from 'node:readline';
import { mkdtempDisposableSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { chromium, expect } from '../references/ilts-04/node_modules/@playwright/test/index.mjs';
import { study } from '../references/author-study/session.mjs';
import { address, start, transport } from '../references/playwright/document-transport.mjs';
import { site } from '../references/playwright/site.mjs';
import { workspace } from './workspace.mjs';
import { serve } from './server.mjs';

function folder(t) {
  const root = mkdtempDisposableSync(join(tmpdir(), 'guest-visit-'));
  t.after(() => root.remove());
  return root.path;
}

const host = root => workspace(root, { allowDiscovery: true, guestMode: 'restricted' });
const preview = (app, url = start) => app('visitpreview', { url });
const permit = async app => {
  const { token, url } = await preview(app);
  return { token, url };
};

test('operator configuration selects the guest policy before a visit without a client override', async t => {
  for (const guestMode of [undefined, 'interactive', 'restricted']) {
    const root = folder(t);
    const config = join(root, 'sites.json');
    const stylesheetRules = guestMode && [{ url: start + 'styles?media=print', sha256: 'a'.repeat(64) }];
    writeFileSync(config, JSON.stringify({ guestMode, stylesheetRules }));
    const child = spawn(process.execPath, ['server.mjs'], {
      cwd: import.meta.dirname, timeout: 10000, stdio: ['ignore', 'pipe', 'ignore'],
      env: { A11YQUEST_HOME: root, A11YQUEST_SITES: config, SystemRoot: process.env.SystemRoot },
    });
    const lines = createInterface({ input: child.stdout });
    try {
      const iterator = lines[Symbol.asyncIterator]();
      await iterator.next(); // The first line is a privacy reminder.
      const { origin, hash } = new URL((await iterator.next()).value);
      const response = await fetch(origin + '/api/explorepreview', {
        method: 'POST', headers: { origin, 'x-workspace': hash.slice(1), 'content-type': 'application/json' },
        body: JSON.stringify({ url: start, brief: 'Focus on Trails' }),
      });
      assert.equal(response.status, 200);
      const review = await response.json();
      assert.equal(review.interactive, guestMode === 'restricted' ? undefined : true);
      assert.equal(review.stylePolicy, guestMode === 'restricted' ? undefined : guestMode ? 2 : 1);
      assert.doesNotMatch(JSON.stringify(review), /media=print|a{64}/);
      assert.equal(review.problem, guestMode === 'restricted' ? 'interaction' : undefined);
    } finally {
      lines.close();
      if (child.exitCode === null && child.signalCode === null) {
        const exited = once(child, 'exit');
        child.kill();
        await exited;
      }
    }
  }
});

test('address review is local, explicit and separate from accounts, study and replay', async t => {
  const net = transport(t.mock);
  const root = folder(t);
  const app = workspace(root, { allowDiscovery: true, guestMode: 'restricted', prepared: [{ url: 'https://prepared.org/test',
    account: 'guest', project: 'team' }], bindings: '/unused' });
  const disabled = study(join(root, 'study'), 'pitch');
  await assert.rejects(preview(disabled), /disabled/);
  await assert.rejects(disabled('visitallow', {}), /disabled/);
  await assert.rejects(app('preview', { url: start, brief: 'Read the article' }), /Prepared sites/);
  for (const url of ['http://public.org/', 'https://127.1', 'https://[::1]/', 'https://localhost',
    'https://intranet/', 'https://a.local/', 'https://machine.internal/', 'https://a.invalid/',
    'https://a.org:1234/', 'https://a.org./', 'https://user@a.org/', 'https://a.org//other',
    'https://a.org/%2e%2e/', 'https://a.org/token/secret', 'https://a.org/path?sig=value',
    'https://a.org/#secret', 'https://a.org/path\\other', 'https://prepared.org/other']) {
    await assert.rejects(preview(app, url), e => e.field === 'url');
  }
  await assert.rejects(app('visitpreview', { url: start, account: 'guest' }));
  const review = await preview(app, start + 'guide');
  assert.equal(review.url, start + 'guide');
  assert.match(review.details.join(' '), /signed-out guest/);
  assert.equal(review.run, undefined);
  await assert.rejects(app('run', { token: review.token }));
  await app('visitstop', { token: review.token });
  await assert.rejects(app('visitallow', { token: review.token, url: review.url }));
  assert.deepEqual(net.lookups, []);
  assert.deepEqual(net.requests, []);
});

test('a domain is shorthand only when preparing a public HTTPS review', async t => {
  const net = transport(t.mock);
  const app = host(folder(t));
  const domain = new URL(start).hostname;
  const brief = 'Open Read article';
  const view = await app('explorepreview', { url: domain, brief });
  assert.equal(view.url, start);
  assert.deepEqual(view.tasks, [brief]);
  await app('explorestop', { id: view.id });
  const { token, url } = await preview(app, domain.toUpperCase() + '/');
  assert.equal(url, start);
  await assert.rejects(app('visitallow', { token, url: domain }));
  await assert.rejects(app('visitallow', { token, url }));
  for (const value of ['127.0.0.1', 'host.internal', 'user@a.org', '//a.org', 'a.org:443',
    'http://a.org', 'a.org?q=x', 'a.org/#secret', 'a.org/../', 'a.org//', 'a.org\\', 'a.org.',
    'xn--a.org', 'a..org', 'a.org\n', [domain], 'books.toscrape.com']) {
    await assert.rejects(preview(app, value), e => e.field === 'url');
  }
  assert.deepEqual(net.lookups, []);
  assert.deepEqual(net.requests, []);
});

test('expired, superseded, foreign and mismatched choices never dispatch', async t => {
  const net = transport(t.mock);
  const root = folder(t);
  const app = host(root);
  const old = await permit(app);
  const next = await permit(app);
  await assert.rejects(app('visitallow', old));
  await assert.rejects(host(root)('visitallow', next));
  await assert.rejects(host(folder(t))('visitallow', next));
  await assert.rejects(app('visitallow', { ...next, url: start + 'other' }));
  await assert.rejects(app('visitallow', next));
  await assert.rejects(app('visitallow', { ...await permit(app), steps: ['click'] }));
  const expired = await permit(app);
  const later = Date.now() + 300001;
  t.mock.method(Date, 'now', () => later);
  await assert.rejects(app('visitallow', expired));
  assert.deepEqual(net.lookups, []);
  assert.deepEqual(net.requests, []);
  assert.deepEqual(readdirSync(root), []);
});

test('one pinned document leaves a private observation separate from counts and receipts', async t => {
  const root = folder(t);
  const app = host(root);
  const net = transport(t.mock);
  const other = await site(t, () => 'No contact');
  net.body += '<script>location.replace("/other")</script><img src="/asset"><img src="' + other.url + '">';
  net.body += '<p>Unrelated prose</p><input type="password" aria-label="Access" value="private-value">' +
    '<a href="/page?secret=BAD">Unsafe</a><button>visitor@example.org</button>';
  const grant = await permit(app);
  const running = app('visitallow', grant);
  await assert.rejects(app('visitallow', grant));
  await assert.rejects(preview(app));
  const result = await running;
  assert.equal(result.outcome, 'completed');
  assert.equal(result.requests, 1);
  assert.deepEqual(result.observation, { scope: 'page', headings: 1, controls: 4 });
  assert.doesNotMatch(JSON.stringify(result), /Welcome|Read article|Unsafe|private-value|example.org/);
  await assert.rejects(app('visitallow', grant));
  await assert.rejects(app('run', grant));
  assert.deepEqual(other.requests, []);
  assert.deepEqual(net.requests, ['/']);
  const [request] = net.connections;
  assert.equal(request.hostname, address);
  assert.equal(request.servername, new URL(start).hostname);
  assert.equal(request.headers.Host, request.servername);
  assert.equal(request.rejectUnauthorized, true);
  assert.equal(request.method, 'GET');
  assert.equal(request.agent, false);
  assert.deepEqual(Object.keys(request.headers).sort(), ['Accept', 'Accept-Encoding', 'Host']);
  const paths = readdirSync(root).sort();
  assert.equal(paths.length, 3);
  for (const name of paths) {
    const file = join(root, name);
    if (process.platform !== 'win32') assert.equal(statSync(file).mode & 0o077, 0);
    const text = readFileSync(file, 'utf8');
    assert.ok(!text.includes(grant.token));
    assert.doesNotMatch(text, /Unrelated prose|private-value|secret=BAD|visitor@|<script>/);
    if (name.endsWith('-observation.json')) {
      const observation = JSON.parse(text);
      assert.equal(name, 'visit-' + observation.visit + '-observation.json');
      assert.equal(observation.reads, 2);
      const { url, headings, controls } = observation.browserState.value;
      assert.equal(url, start);
      assert.equal(headings[0].name, 'Welcome');
      assert.equal(controls[0].destination, start + 'article');
      assert.ok(controls.slice(1).every(control => control.method === null));
    } else {
      assert.ok(!text.includes(start) && !text.includes('Welcome'));
    }
    if (name.endsWith('-finished.json')) assert.equal(JSON.parse(text).requests, 1);
  }
});

test('stopping during a request reports uncertainty, consumes the choice and never retries', async t => {
  const net = transport(t.mock);
  const started = Promise.withResolvers();
  net.hold = started.resolve;
  const root = folder(t);
  const app = host(root);
  const grant = await permit(app);
  const running = app('visitallow', grant);
  await Promise.race([started.promise, running.then(() => assert.fail('The request never started.'))]);
  assert.equal(readdirSync(root).length, 1);
  await assert.rejects(app('visitstop', { token: 'unrelated' }));
  await app('visitstop', { token: grant.token });
  const result = await running;
  assert.equal(result.outcome, 'cancelled');
  assert.equal(result.uncertain, true);
  assert.deepEqual(net.requests, ['/']);
  await assert.rejects(app('visitallow', grant));
  assert.equal(readdirSync(root).length, 2);
});

test('private, reserved, mixed or changing addresses never reach a connection', async t => {
  const net = transport(t.mock);
  const app = host(folder(t));
  for (const answers of [[], ['127.0.0.1'], ['10.0.0.1'], ['192.0.2.9'], ['169.254.0.1'], ['::1'],
    ['::ffff:127.0.0.1'], ['fe80::1'], ['fc00::1'], ['2001:db8::1'], [address, '192.168.0.1']]) {
    net.answers = answers;
    const result = await app('visitallow', await permit(app));
    assert.equal(result.outcome, 'unverified');
    assert.equal(result.requests, 0);
  }
  for (const change of ['127.0.0.1', '93.184.216.35']) {
    net.nextAnswers = [address];
    net.answers = [change];
    const result = await app('visitallow', await permit(app));
    assert.equal(result.outcome, 'unverified');
    assert.equal(result.requests, 0);
  }
  assert.equal(net.connections.length, 0);
  net.answers = ['2606:4700:4700::1111'];
  assert.equal((await app('visitallow', await permit(app))).outcome, 'completed');
  assert.equal(net.connections[0].hostname, net.answers[0]);
});

test('TLS mismatches, redirects, downloads and frames never trigger an extra request', async t => {
  const net = transport(t.mock);
  const app = host(folder(t));
  for (const [authorized, peer] of [[false, address], [true, '127.0.0.1']]) {
    Object.assign(net, { authorized, peer });
    assert.equal((await app('visitallow', await permit(app))).outcome, 'unverified');
  }
  assert.deepEqual(net.requests, []);
  for (const [status, headers, body] of [
    [302, { location: start + 'other' }], [200, { 'content-disposition': 'attachment' }],
    [200, { refresh: '0;url=/other' }], [200, {}, '<iframe src="/frame"></iframe>'],
  ]) {
    Object.assign(net, { authorized: true, peer: address, status, headers, body: body ?? '' });
    const before = net.requests.length;
    assert.equal((await app('visitallow', await permit(app))).outcome, 'unverified');
    assert.deepEqual(net.requests.slice(before), ['/']);
  }
});

test('a closed client or a stop during resolution prevents dispatch', async t => {
  const net = transport(t.mock);
  const app = host(folder(t));
  const result = await app('visitallow', await permit(app), AbortSignal.abort());
  assert.equal(result.outcome, 'cancelled');
  assert.deepEqual(net.lookups, []);
  const grant = await permit(app);
  let stop;
  net.onLookup = () => { stop = app('visitstop', { token: grant.token }); };
  const stopped = await app('visitallow', grant);
  assert.equal((await stop).outcome, 'stopping');
  assert.equal(stopped.outcome, 'cancelled');
  assert.equal(stopped.uncertain, false);
  assert.deepEqual(net.connections, []);
});

test('the work deadline aborts an in-flight request without silently starting over', async t => {
  const net = transport(t.mock);
  const app = host(folder(t));
  const deadline = new AbortController();
  const timeout = AbortSignal.timeout;
  t.mock.method(AbortSignal, 'timeout', ms => ms === 30000 ? deadline.signal : timeout(ms));
  net.hold = () => deadline.abort();
  const grant = await permit(app);
  const result = await app('visitallow', grant);
  assert.equal(result.outcome, 'expired');
  assert.equal(result.uncertain, true);
  await assert.rejects(app('visitallow', grant));
  assert.deepEqual(net.requests, ['/']);
});

test('a keyboard user can decline, stop an outstanding visit and keep the draft at 320px', async t => {
  const net = transport(t.mock);
  const { url, server } = await serve(folder(t), { guestMode: 'restricted' });
  t.after(() => server.close());
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 320, height: 650 }, forcedColors: 'active' });
  const button = name => page.getByRole('button', { name, exact: true });
  const heading = name => page.getByRole('heading', { level: 1, name });
  const draft = page.getByLabel('Steps to follow');
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(url);
  const address = page.getByLabel('Starting URL');
  const domain = new URL(start).hostname;
  await address.fill('books.toscrape.com');
  await draft.fill('Open Travel');
  await button('Review plan').press('Enter');
  await expect(heading('Review your plan')).toBeFocused();
  await button('Edit brief').press('Enter');
  await address.fill(domain);
  await expect(address).toHaveAccessibleDescription(/domain uses HTTPS/);
  assert.equal(await address.evaluate(field => field.validity.valid), true);
  await draft.fill('Keep these steps private');
  await button('Review new site').press('Enter');
  await expect(heading('Allow the starting visit?')).toBeFocused();
  await expect(page.getByText(start, { exact: true })).toBeVisible();
  await button('Return without visiting').press('Enter');
  await expect(draft).toBeFocused();
  await expect(address).toHaveValue(domain);
  await expect(draft).toHaveValue('Keep these steps private');
  await button('Review a guest visit').press('Enter');
  await expect(heading('Allow one guest visit?')).toBeFocused();
  await expect(page.getByText(start, { exact: true })).toBeVisible();
  await expect(page.getByText(/signed-out guest/)).toBeVisible();
  await expect(page.getByText(/Save a private record/)).toBeVisible();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
  await page.keyboard.press('Tab');
  await expect(button('Return without visiting')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(draft).toHaveValue('Keep these steps private');
  assert.deepEqual(net.lookups, []);
  const started = Promise.withResolvers();
  net.hold = started.resolve;
  await button('Review a guest visit').press('Enter');
  await button('Allow one guest visit').press('Enter');
  await expect(heading('Checking the page')).toBeFocused();
  await Promise.race([started.promise, heading('Checking the page').waitFor({ state: 'hidden' }).then(() => {
    throw new Error('The visit ended before the test could stop it.');
  })]);
  await page.keyboard.press('Tab');
  await expect(button('Stop visit')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(heading('Visit stopped')).toBeFocused();
  await expect(page.getByText(/effect is uncertain/)).toBeVisible();
  await button('Return to your draft').press('Enter');
  await expect(draft).toHaveValue('Keep these steps private');
  assert.deepEqual(net.requests, ['/']);
  net.hold = undefined;
  await button('Review a guest visit').press('Enter');
  await button('Allow one guest visit').press('Enter');
  await expect(heading('The page opened')).toBeFocused();
  await expect(page.getByText(/1 heading and 1 control on the page\./)).toBeVisible();
  await expect(page.getByText(/Welcome|Read article/)).toHaveCount(0);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
  await button('Return to your draft').press('Enter');
  await expect(draft).toHaveValue('Keep these steps private');
  assert.deepEqual(net.requests, ['/', '/']);
  assert.deepEqual(errors, []);
});
