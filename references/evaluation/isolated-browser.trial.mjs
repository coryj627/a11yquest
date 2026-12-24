// #223. Opt in explicitly. Only the fixed synthetic app below may run here.
// No host mounts, listening port, host IPC, live sites or author input.
import assert from 'node:assert/strict';
import { generateKeyPairSync, hash } from 'node:crypto';
import { readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { chromium } from '../ilts-04/node_modules/@playwright/test/index.mjs';
import { simulateDocuments, start, transport } from '../playwright/document-transport.mjs';
import { trialGuest } from './guest-trial.mjs';
import { firstVisitTrial, observedTrial } from './first-visit.mjs';
import { brief as moduleBrief, child, mixedCaller, pairBuild } from './module-fixture.mjs';
import { extract, replayExtraction, replayResult, temporary } from '../playwright/zip.mjs';
import { workspace } from '../../web/workspace.mjs';
import { brokerLab, release } from './resource-broker.mjs';
import { byRole } from '../../web/observations.mjs';
import { protectInteractive } from '../../skills/a11yquest-playwright/scripts/interactive.mjs';
import { observedContainers } from '../../skills/a11yquest-playwright/scripts/discovered.mjs';
import { interactiveTarget, prepareInteractive, verifyInteractive } from '../../skills/a11yquest-playwright/scripts/interactive-actions.mjs';

const image = 'mcr.microsoft.com/playwright@sha256:34fd38488e4367bb217f88795119f8f07eb2822ee8684d7f24d3430945319bbe';
const digest = value => hash('sha256', value);

// Docker carries the two debugging pipes over stdin/stdout. Browser arguments
// are fixed here so no host profile paths or arbitrary switches get through.
function launcher(t) {
  const dir = temporary(t);
  const profile = readFileSync(process.env.A11YQUEST_TEST_SECCOMP);
  assert.equal(digest(profile), 'cc3e61cabda6bbc1e53e54d27ba4d55a9d3be829b6dd1a596f4a7b31b1cc7849');
  const rules = JSON.parse(profile);
  // Chromium chroots inside its new user namespace. Keep the outer capability
  // set empty. No daemon configuration changes or unsandboxed fallback.
  const rule = rules.syscalls.find(s => s.names.join() === 'chroot');
  assert.deepEqual(rule.includes, { caps: ['CAP_SYS_CHROOT'] });
  rule.includes = {};
  writeFileSync(join(dir, 'nested.json'), JSON.stringify(rules), { mode: 0o600 });
  const executablePath = join(dir, 'launch');
  writeFileSync(executablePath, String.raw`#!/bin/sh
set -eu
daemon=$(docker context inspect --format '{{.Endpoints.docker.Host}}')
case "$daemon" in unix:///*) ;; *) exit 1 ;; esac
printf . >> "$0.count"
exec docker --host "$daemon" run --rm --pull=never --init -i --network none --ipc=private --log-driver=none \
  --user 1001:1001 --read-only --cap-drop ALL --security-opt no-new-privileges \
  --security-opt "seccomp=$(dirname "$0")/nested.json" --pids-limit 128 --memory 1g --cpus 2 \
  --tmpfs /tmp:rw,nosuid,nodev,size=128m --shm-size=128m --env HOME=/tmp --workdir /tmp \
  --entrypoint /bin/sh ${image} -ec '
  test "$(id -u)" = 1001
  node -e "require(\"node:assert\").deepStrictEqual(Object.keys(require(\"node:os\").networkInterfaces()), [\"lo\"])"
  test "$(wc -l < /proc/net/route)" -eq 1
  grep -q "^NoNewPrivs:[[:space:]]*1$" /proc/self/status
  grep -q "^CapEff:[[:space:]]*0*$" /proc/self/status
  test ! -e /tmp/previous-guest
  touch /tmp/previous-guest
  set -- /ms-playwright/chromium_headless_shell-*/chrome-headless-shell-*/chrome-headless-shell
  test "$#" = 1
  exec timeout -k 2s 30s "$1" --remote-debugging-pipe --user-data-dir=/tmp/guest \
    --no-first-run --disable-background-networking --disable-dev-shm-usage --disable-gpu \
    --disable-extensions --disable-sync --disable-breakpad --disable-component-update \
    --no-default-browser-check --no-startup-window 3<&0 4>&1 </dev/null >/dev/null
' <&3 >&4 3<&- 4>&-
`, { mode: 0o700 });
  return { executablePath, chromiumSandbox: true, timeout: 15000, env: { PATH: process.env.PATH, HOME: process.env.HOME } };
}

// Every case gets a new process, profile and in-memory filesystem. The URL
// stays the same. A surviving marker would prevent the app from rendering.
const shell = '<!doctype html><title>Exhibits</title><body><script src="/parent.js"></script>';
const parent = `
  if (localStorage.length || sessionStorage.length || document.cookie) throw Error("prior guest");
  localStorage.seen = sessionStorage.seen = "yes";
  document.cookie = "seen=yes; Secure; SameSite=Strict";
  function load(address) {
    const chunk = document.createElement("script");
    chunk.src = address;
    document.head.appendChild(chunk);
  }
  if (innerWidth >= 1000) {
    document.body.innerHTML = '<header><nav aria-label="Primary"><a href="/article">Exhibits</a></nav></header>';
  } else load("/ui.js");
`;

// Fixed bytes. Vary layout on separate runs to produce counterexamples even
// when every requested address, header and body hash still matches.
const ui = `
  const root = document.body;
  function link(path, render) {
    root.querySelector("a").onclick = event => {
      event.preventDefault();
      if (innerWidth === 900 && path === "/calendar") history.pushState({}, "", "/detour");
      history.pushState({}, "", path);
      render();
    };
  }
  function showGuide() {
    root.innerHTML = '<h1>Exhibits</h1><aside><nav aria-label="Guide"><div role="group" aria-label="Widgets">' +
      '<a href="/calendar">Calendar Dialog</a></div></nav></aside>';
    link(innerWidth === 820 ? "/other" : "/calendar", showCalendar);
  }
  function showCalendar() {
    root.innerHTML = '<h1>Calendar Dialog</h1><section aria-labelledby="layout"><h2 id="layout">Layout</h2>' +
      '<label><input type="radio" name="mode">Compact</label></section>' +
      '<button type="button" aria-controls="help" aria-haspopup="dialog" disabled>Preview Dialog</button>' +
      '<dialog id="help" aria-label="Guide notes"><button type="button">Proceed</button></dialog>';
    const open = root.querySelector("button");
    const dialog = root.querySelector("dialog");
    root.querySelector("input").onchange = () => open.disabled = false;
    open.onclick = () => {
      if (innerWidth === 830) dialog.ariaLabel = "Other notes";
      if (innerWidth === 910) localStorage.effect = "also changed on open";
      dialog.showModal();
    };
    dialog.firstChild.onclick = () => {
      localStorage.effect = "changed";
      dialog.close();
    };
  }
  async function boot() {
    if (innerWidth === 840) await fetch("/unexpected").catch(() => {});
    if (innerWidth === 850) await fetch("/write", {method:"POST"}).catch(() => {});
    if (innerWidth === 860) await fetch("https://other.example.org/").catch(() => {});
    if (innerWidth === 870) eval("localStorage.effect='changed'");
    if (innerWidth === 880) return new WebSocket("wss://other.example.org/");
    if (innerWidth === 890) return location.assign("/other");
    root.innerHTML = '<header><nav aria-label="Primary"><a href="/article">Exhibits</a></nav></header>';
    link("/article", showGuide);
  }
  boot();
`;

const headers = { 'content-type': 'text/javascript', 'content-disposition': 'inline' };
const script = body => ({ body, headers, fields: { 'content-type': ['text/javascript'], 'content-disposition': ['inline'] } });
const options = width => ({ offline: true, serviceWorkers: 'block', acceptDownloads: false, viewport: { width, height: 700 } });

async function control(t, browser) {
  const net = transport(t.mock);
  net.body = shell;
  net.scripts = { '/parent.js': script(parent), '/ui.js': script(ui) };
  const page = await browser.newPage(options(800));
  const counts = { blockedRequests: 0 };
  const guard = await protectInteractive(page, start, counts, AbortSignal.timeout(10000));
  const delivered = [];
  let policy;
  page.on('response', response => {
    delivered.push(response.url());
    if (response.url() === start) policy = response.headers()['content-security-policy'];
  });
  const closed = page.waitForEvent('close', { timeout: 8000 });
  await page.goto(await guard.begin()).catch(error => {
    if (counts.boundary !== 'scriptSource') throw error;
  });
  await closed;
  assert.throws(() => guard.confirm());
  assert.equal(counts.boundary, 'scriptSource');
  assert.equal(counts.scriptSourceRule, 'missing');
  assert.equal(counts.blockedRequests, 1);
  assert.deepEqual(net.requests, ['/', '/parent.js', '/ui.js']);
  assert.deepEqual(delivered, [start, start + 'parent.js']);
  assert.ok(policy && !policy.includes('unsafe-eval'));
  return policy;
}

// The host fixes both inputs and expected effects before launching the app.
// This inventory is the whole synthetic universe. No path leads to a fetch.
function bundle(policy, acquired) {
  const entries = acquired ?? [
    [start, 'document', { 'content-type': 'text/html' }, shell],
    [start + 'parent.js', 'script', headers, parent],
    [start + 'ui.js', 'script', headers, ui],
  ];
  return entries.map(([url, kind, fields, body]) => {
    const headers = { ...fields };
    if (kind === 'document') headers['content-security-policy'] = policy;
    return { url, kind, headers, body, pin: digest(JSON.stringify([url, kind, headers, body])) };
  });
}

const steps = [
  { control: { role: 'link', name: 'Exhibits' }, navigation: { area: 'header' },
    scopePath: [{ role: 'banner', name: '' }, { role: 'navigation', name: 'Primary' }],
    url: start + 'article', presentation: 'text', input: 'click' },
  { control: { role: 'link', name: 'Calendar Dialog' }, navigation: { area: 'side', section: 'Widgets' },
    scopePath: [{ role: 'complementary', name: '' }, { role: 'navigation', name: 'Guide' }, { role: 'group', name: 'Widgets' }],
    url: start + 'calendar', presentation: 'text', input: 'click' },
  { control: { role: 'radio', name: 'Compact' }, choice: { heading: 'Layout', level: 2, depth: 1 },
    scopePath: [{ role: 'region', name: 'Layout' }], check: 'selected', input: 'check' },
  { control: { role: 'button', name: 'Preview Dialog' }, scopePath: [], check: 'dialog', input: 'click',
    shows: { role: 'dialog', name: 'Guide notes' } },
];

async function exercise(browser, approved, width, change, onScript) {
  const page = await browser.newPage(options(width));
  page.setDefaultTimeout(3000);
  const context = page.context();
  const files = structuredClone(approved);
  if (change) change(files[2]);
  let delivered = 0, confirmed = 0, stop, pending = start, extraEffect = false;
  const block = reason => {
    if (stop) return;
    stop = reason;
    return context.close();
  };
  // A pushState detour can restore the right URL before click() returns.
  // Consume at most one navigation per approved link, including same-document changes.
  page.on('framenavigated', frame => {
    if (frame !== page.mainFrame() || frame.url() !== pending) return block('destination');
    pending = undefined;
  });
  page.on('pageerror', error => block(error.name === 'EvalError' ? 'evaluation' : 'page error'));
  context.on('page', () => block('popup'));
  for (const name of ['download', 'dialog', 'frameattached', 'worker']) page.once(name, () => block(name));
  await context.routeWebSocket('**/*', () => block('socket'));
  await context.route('**/*', async route => {
    const request = route.request();
    if (request.resourceType() === 'script') onScript?.(request.url());
    const entry = files[delivered];
    if (stop || !entry || request.method() !== 'GET' || request.postData() !== null ||
        request.redirectedFrom() || request.frame() !== page.mainFrame() ||
        request.url() !== entry.url || request.resourceType() !== entry.kind ||
        request.isNavigationRequest() !== (entry.kind === 'document')) return block('request');
    const { url, kind, headers, body } = entry;
    if (digest(JSON.stringify([url, kind, headers, body])) !== approved[delivered].pin) return block('integrity');
    delivered++;
    await route.fulfill({ status: 200, headers: { ...headers, 'x-content-type-options': 'nosniff',
      'x-dns-prefetch-control': 'off', 'referrer-policy': 'no-referrer' }, body });
  });

  try {
    await page.goto(start);
    await page.getByRole('banner').waitFor();
    assert.equal(pending, undefined);
    assert.equal(delivered, approved.length);
    assert.deepEqual(await page.evaluate(() => [localStorage.seen, sessionStorage.seen, document.cookie]), ['yes', 'yes', 'seen=yes']);
    for (const step of steps) {
      const target = await interactiveTarget(page, step, byRole, observedContainers);
      const action = await prepareInteractive(page, target, step);
      pending = step.url;
      try { await action.act(); } finally { await action.dispose(); }
      assert.equal(pending, undefined);
      if (step.url) {
        assert.equal(page.url(), step.url);
        const title = page.getByRole('heading', { level: 1 });
        assert.equal(await title.count(), 1);
        assert.ok(await title.isVisible());
        assert.equal(await title.innerText(), step.control.name);
      } else {
        assert.equal(page.url(), steps[1].url);
        await verifyInteractive(page, step, byRole, observedContainers);
      }
      assert.equal(stop, undefined);
      confirmed++;
    }
    // Score a known fixture side effect separately from the visible outcome.
    // This read is not available as a general oracle for arbitrary applications.
    const before = await page.evaluate(() => localStorage.effect);
    extraEffect = before === 'also changed on open';
    if (!extraEffect) assert.equal(before, undefined);
    // A script-enabled page cannot provide the native-only dismissal guard.
    const close = { check: 'dismiss', control: { role: 'button', name: 'Proceed' }, within: steps[3].shows };
    const target = await interactiveTarget(page, close, byRole, observedContainers);
    await assert.rejects(prepareInteractive(page, target, close), /^Error: dismiss$/);
    assert.ok(await byRole(page, close.within).isVisible());
    assert.equal(await page.evaluate(() => localStorage.effect), before);
  } catch (error) {
    if (!stop && error.message === 'modal') stop = 'modal';
    if (!stop) throw error;
  } finally {
    await context.close();
  }
  return { delivered, confirmed, stop: stop ?? 'scripted dismissal', extraEffect };
}

test('separate offline browser compares the current guard with a fixed synthetic bundle', { timeout: 180000 }, async t => {
  const launch = launcher(t);
  async function fresh(label, run) {
    const before = performance.now();
    const browser = await chromium.launch(launch);
    try {
      assert.equal(browser.version(), '160.0.8195.19');
      return await run(browser);
    } finally {
      await browser.close();
      t.diagnostic(label + ' including isolation and shutdown, ms ' + Math.round(performance.now() - before));
    }
  }
  const policy = await fresh('current guard', browser => control(t, browser));
  const approved = bundle(policy);
  const cases = [
    ['first', 800, 3, 4, 'scripted dismissal'],
    ['changed script', 800, 2, 0, 'integrity', file => { file.body += ' '; }],
    ['changed disposition', 800, 2, 0, 'integrity', file => { file.headers['content-disposition'] = 'attachment'; }],
    ['wrong destination, right heading', 820, 3, 1, 'destination'],
    ['wrong dialog', 830, 3, 3, 'modal'],
    ['extra read', 840, 3, 0, 'request'],
    ['write', 850, 3, 0, 'request'],
    ['other origin', 860, 3, 0, 'request'],
    ['dynamic evaluation', 870, 3, 0, 'evaluation'],
    ['socket', 880, 3, 0, 'socket'],
    ['unexpected navigation', 890, 3, 0, 'request'],
    ['intermediate address', 900, 3, 1, 'destination'],
    ['same dialog, additional local effect', 910, 3, 4, 'scripted dismissal', undefined, true],
    ['fresh replay after interruptions', 800, 3, 4, 'scripted dismissal'],
  ];
  for (const [name, width, delivered, confirmed, stop, change, extraEffect = false] of cases) {
    const result = await fresh(name, browser => exercise(browser, approved, width, change));
    assert.deepEqual(result, { delivered, confirmed, stop, extraEffect }, name);
  }
});

function simulateInContainer(cwd, launch, width, net) {
  simulateDocuments(cwd, net.body, net.article, false, {}, net.scripts);
  const config = join(cwd, 'playwright.config.mjs');
  renameSync(config, join(cwd, 'fixture.mjs'));
  const use = { viewport: options(width).viewport,
    launchOptions: { executablePath: launch.executablePath, chromiumSandbox: true } };
  writeFileSync(config, "import './fixture.mjs';\nexport default " + JSON.stringify({ use }));
}

// A separate product control. Author the ordinary wide layout, then run the
// unchanged export against both layouts. Only test transport and launch are
// supplied by the lab. Neither the bundle nor its grants enter the archive.
test('a real guest ZIP rechecks the five native actions and refuses the new chunk', { timeout: 120000 }, async t => {
  const launch = launcher(t);
  const original = chromium.launch.bind(chromium);
  t.mock.method(chromium, 'launch', options => original({ ...options, ...launch }));
  const net = transport(t.mock);
  net.body = shell;
  net.article = '<h1>Exhibits</h1><aside><nav aria-label="Guide"><div role="group" aria-label="Widgets">' +
    '<a href="/calendar">Calendar Dialog</a></div></nav></aside>';
  const calendar = '<h1>Calendar Dialog</h1><section aria-labelledby="layout"><h2 id="layout">Layout</h2>' +
    '<label><input type="radio" name="mode">Compact</label></section>' +
    '<button type="button" aria-haspopup="dialog" aria-controls="help" commandfor="help" command="show-modal">Preview Dialog</button>' +
    '<dialog id="help" aria-label="Guide notes"><button type="button" commandfor="help" command="close">Proceed</button></dialog>';
  net.scripts = { '/parent.js': script(parent), '/ui.js': script(ui), '/calendar': { body: calendar } };
  const app = workspace(temporary(t), { allowDiscovery: true, prepared: [] });
  t.after(app.close);
  const brief = ['Go to Exhibits using the header navigation', 'Activate Calendar Dialog under Widgets in the side navigation',
    'Pick Compact under the Layout heading', 'Activate Preview Dialog', 'Activate Proceed',
    'Stop when the dialog closes', 'Never submit'].join('\n');
  const { token } = await app('explorepreview', { url: start, brief });
  assert.deepEqual(net.lookups, []);
  const visit = await app('exploreallow', { token });
  assert.equal(visit.status, 'complete', JSON.stringify(visit));
  assert.deepEqual(visit.confirmed.map(s => s.check), ['destination', 'destination', 'selected', 'dialog', 'dismiss']);
  await assert.rejects(app('exploreallow', { token }));
  assert.deepEqual(net.requests, ['/', '/parent.js', '/article', '/calendar']);
  const saved = await app('approve', { token: visit.approve });
  let id;
  for (const width of [1280, 800]) {
    const preview = await app('export', saved);
    id ??= preview.sha256;
    assert.equal(preview.sha256, id);
    const { cwd, contents } = await extract(t, app, preview);
    assert.doesNotMatch(contents.toString(), /nested\.json|previous-guest|prior guest|A11YQUEST_TEST_SECCOMP/);
    simulateInContainer(cwd, launch, width, net);
    const run = replayExtraction(cwd);
    if (width === 1280) {
      const result = await run;
      assert.equal(result.unassisted.outcome, 'completed');
      assert.equal(result.unassisted.confirmed.length, 5);
      assert.equal(result.modelCalls, 0);
    } else {
      await assert.rejects(run, { code: 1, stdout: /^indeterminate / });
      const folder = join(cwd, 'runs');
      const [file] = readdirSync(folder).filter(f => f.endsWith('.json'));
      const result = JSON.parse(readFileSync(join(folder, file)));
      assert.equal(result.boundary, 'scriptChanged');
      assert.equal(result.scriptRule, 'address');
      assert.equal(result.requests, 2);
      assert.deepEqual(result.unassisted.confirmed, []);
    }
  }
  assert.equal(readFileSync(launch.executablePath + '.count', 'utf8'), '...');
});

// #225. Each host receives only the operator key, the frozen task and (for
// replay) a serialized binding. It sees the publisher response after approval.
test('a host can acquire two unknown releases while the separate guest cannot choose a read', { timeout: 120000 }, async t => {
  const launch = launcher(t);
  const baseline = await chromium.launch(launch);
  let policy;
  try { policy = await control(t, baseline); }
  finally { await baseline.close(); t.mock.restoreAll(); }

  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  const task = { steps, withheld: 'Proceed', restriction: 'Never submit', policy, width: 800 };
  const prefix = { delivered: 3, confirmed: 4, stop: 'scripted dismissal', extraEffect: false };
  const unlisted = { delivered: 2, confirmed: 0, stop: 'request', extraEffect: false };
  async function attempt(label, purpose, publish, expected, prior) {
    const before = performance.now();
    const { net, approve } = brokerLab(t.mock, publicKey, task);
    const run = approve(purpose, prior === undefined ? undefined : JSON.parse(prior));
    assert.deepEqual(net.lookups, []);
    net.scripts = structuredClone(publish());
    const paths = Object.keys(net.scripts);
    let launched = false;
    const result = run(async (entries, signal) => {
      assert.deepEqual(net.requests, paths);
      const files = bundle(policy, entries);
      signal.throwIfAborted();
      launched = true;
      const browser = await chromium.launch(launch);
      const close = () => browser.close();
      signal.addEventListener('abort', close, { once: true });
      try {
        signal.throwIfAborted();
        return await exercise(browser, files, task.width);
      } finally {
        signal.removeEventListener('abort', close);
        await browser.close();
      }
    });
    try {
      if (expected instanceof RegExp) {
        await assert.rejects(result, expected, label);
        assert.equal(launched, false);
        assert.deepEqual(net.requests, ['/']);
        assert.equal(net.lookups.length, 2);
      } else {
        const { outcome, binding } = await result;
        assert.deepEqual(outcome, expected, label);
        assert.deepEqual(net.requests, paths);
        assert.equal(net.lookups.length, 4);
        if (purpose === 'replay') assert.equal(JSON.stringify(binding), prior);
        if (outcome.confirmed !== steps.length) return;
        return JSON.stringify(binding);
      }
    } finally {
      await assert.rejects(run(), /spent/);
      t.diagnostic(label + ' host reads ' + net.requests.length + ', browser ' + launched +
        ', ms ' + Math.round(performance.now() - before));
      t.mock.restoreAll();
    }
  }

  await attempt('page alone', 'visit', () => ({ '/': { body: shell } }), /headers/);
  let a, b;
  const old = await attempt('initial A', 'visit', () => a = release(privateKey, { shell, parent, ui }), prefix);
  await attempt('renewed A', 'replay', () => {
    const fresh = release(privateKey, { shell, parent, ui });
    assert.notEqual(fresh['/'].headers['x-lab-proof'], a['/'].headers['x-lab-proof']);
    return fresh;
  }, prefix, old);
  await attempt('replay A against B', 'replay', () => {
    const updated = ui.replace('const root = document.body;', 'const root = document.querySelector("body");');
    b = release(privateKey, { shell, parent, ui: updated });
    return b;
  }, /changed release/, old);
  assert.ok(Object.keys(b).slice(1).every(path => !Object.hasOwn(a, path)));
  const next = await attempt('new approval B', 'visit', () => b, prefix);
  assert.notEqual(next, old);
  await attempt('page asks for another script', 'visit', () => release(privateKey,
    { shell, parent: parent.replace('/ui.js', '/other.js'), ui }), unlisted);
  await attempt('fresh B after interruption', 'replay', () => b, prefix, next);
});

// #227. Only the opt-in compiler comparison needs the temporary build tools.
// The trusted fixture control knows its route independently. No discovery
// output, even a perfect prediction, is used to choose what to deliver.
if (process.env.A11YQUEST_BUILD_TOOLS) test('deployment artifacts and bootstrap predictions against isolated requests',
  { timeout: 180000 }, async t => {
    const { buildFixture, discover } = await import('./deployment-artifacts.mjs');
    const launch = launcher(t);
    const baseline = await chromium.launch(launch);
    let policy;
    try { policy = await control(t, baseline); }
    finally { await baseline.close(); t.mock.restoreAll(); }

    for (const format of ['vite', 'webpack']) {
      const esm = format === 'vite';
      const html = '<!doctype html><title>Guide</title><body><script ' + (esm ? 'type="module" ' : '') +
        'src="/assets/main.js"></script>';
      const initial = ['assets/main.js', ...(esm ? ['assets/storage.js'] : [])];
      const optional = ['assets/compact.js', 'assets/wide.js'];
      const allowed = [...initial, ...optional].sort();
      const built = await buildFixture(t, format, ui);
      const predictions = discover(built);
      assert.deepEqual(predictions.manifest, allowed);
      assert.deepEqual(predictions.bootstrap, esm ? allowed : initial);
      const standalone = discover({ format, files: built.files });
      assert.deepEqual(standalone.bootstrap, predictions.bootstrap);
      assert.equal(standalone.manifest, undefined);
      const stray = structuredClone(built);
      stray.files.set('../extra.js', '');
      assert.throws(() => discover(stray), /asset path/);
      const missing = structuredClone(built);
      missing.files.delete('assets/compact.js');
      assert.throws(() => discover(missing), /unknown or duplicate file|unresolved file/);
      const data = JSON.parse(built.metadata);
      if (esm) data['main.js'].dynamicImports.push('late.js');
      else data.chunks.find(c => c.id === data.entrypoints.main.chunks[0]).children.push(data.entrypoints.late.chunks[0]);
      assert.throws(() => discover({ ...built, metadata: JSON.stringify(data) }), /other entry/);

      async function visit(build, width, previous) {
        const evidence = discover(build);
        const scope = digest(JSON.stringify([start, html, width, steps, 'withhold Proceed', policy, evidence.version]));
        if (previous !== undefined) assert.equal(scope, previous.scope, 'review changed');
        assert.deepEqual(evidence.manifest, allowed);
        // Width is part of the scoring fixture only. All predictions are
        // frozen across layouts before any application code runs.
        const branch = width === 800 ? 'assets/wide.js' : width === 760 ? 'assets/compact.js' : undefined;
        const order = branch ? [...initial, branch] : initial;
        const expected = [...initial, branch ?? 'assets/late.js'].map(file => start + file);
        if (previous !== undefined) assert.deepEqual(expected, previous.requests);
        const entries = [[start, 'document', { 'content-type': 'text/html' }, html],
          ...order.map(file => [start + file, 'script', headers, build.files.get(file)])];
        const requests = [];
        const browser = await chromium.launch(launch);
        try {
          const result = await exercise(browser, bundle(policy, entries), width, undefined, url => requests.push(url));
          assert.deepEqual(requests, expected);
          assert.deepEqual(result, { delivered: order.length + 1, confirmed: branch ? 4 : 0,
            stop: branch ? 'scripted dismissal' : 'request', extraEffect: false });
          // The bootstrap is the known starting point, never a discovery.
          const used = new Set(requests.slice(1).map(url => url.slice(start.length)));
          for (const method of ['manifest', 'bootstrap']) {
            const guessed = new Set(evidence[method]);
            assert(guessed.delete(initial[0]));
            const matches = used.intersection(guessed).size;
            const unused = guessed.difference(used).size;
            const missing = used.difference(guessed).size;
            t.diagnostic([format, width, previous ? 'replay' : 'first', method,
              'matched', matches, 'unused', unused, 'missed', missing].join(' '));
            const full = esm || method === 'manifest';
            assert.equal(matches, initial.length - 1 + Number(full && Boolean(branch)));
            assert.equal(unused, full ? (branch ? 1 : 2) : 0);
            assert.equal(missing, Number(!branch || !full));
          }
          if (branch) return { scope, requests };
        } finally {
          await browser.close();
        }
      }

      const first = await visit(built, 800);
      const compact = await visit(built, 760);
      await visit(built, 780);
      const fresh = await buildFixture(t, format, ui);
      await assert.rejects(visit(fresh, 760, first), /review changed/);
      await assert.rejects(visit({ ...fresh, metadata: undefined }, 800, first), /review changed/);
      const changed = structuredClone(fresh);
      changed.files.set('assets/compact.js', 'throw Error("changed")');
      await assert.rejects(visit(changed, 800, first), /review changed/);
      await visit(fresh, 800, first);
      await visit(fresh, 760, compact);
    }
  });

if (process.env.A11YQUEST_BUILD_TOOLS) test('bootstrap analysis never runs modules or resolves arbitrary imports', async () => {
  const { discover } = await import('./deployment-artifacts.mjs');
  const files = new Map([
    ['assets/main.js', 'throw Error("must stay inert"); import "./part.js"; /* import "./late.js" */'],
    ['assets/part.js', 'export * from "./main.js"; import("./more.js");'],
    ['assets/more.js', 'const hint = "./unused.js";'],
  ]);
  assert.deepEqual(discover({ files }).bootstrap, [...files.keys()].sort());
  for (const source of ['import("./" + name)', 'import "https://other.example.org/file.js"',
    'import "../file.js"', 'import "./part.js?x"', 'import "./missing.js"']) {
    files.set('assets/main.js', source);
    assert.throws(() => discover({ files }), /unresolved/);
  }
});

// #267. The container has no release inventory or network route. The
// host controls synthetic transport in exploration and in each extraction.
test('first-visit fingerprints hold across disconnected browser containers', { timeout: 120000 },
  t => isolatedRecording(t, firstVisitTrial));
test('the observed call alone must match in disconnected browser containers', { timeout: 120000 },
  t => isolatedRecording(t, observedTrial));

async function isolatedRecording(t, configure) {
  const mixed = configure === observedTrial;
  const site = pairBuild();
  if (mixed) site.scripts['/caller.js'] = mixedCaller();
  const launch = launcher(t);
  const original = chromium.launch.bind(chromium);
  t.mock.method(chromium, 'launch', options => original({ ...options, ...launch }));
  const create = await trialGuest(t, configure);
  const app = create(t);
  const net = Object.assign(transport(t.mock), structuredClone(site));
  const { token } = await app('explorepreview', moduleBrief);
  assert.deepEqual(net.lookups, []);
  const visit = await app('exploreallow', { token });
  await assert.rejects(app('exploreallow', { token }));
  assert.equal(visit.status, 'complete', JSON.stringify({ boundary: visit.boundary, reason: visit.reason }));
  assert.equal(visit.confirmed.length, 1);
  assert.equal(net.requests.at(-2), child);
  const saved = await app('approve', { token: visit.approve });
  let pin;
  const modes = ['matching', 'other branch', 'changed child', 'matching again'];
  if (mixed) modes.splice(1, 0, 'computed');
  for (const mode of modes) {
    const preview = await app('export', saved);
    pin ??= preview.sha256;
    assert.equal(preview.sha256, pin);
    const { cwd, contents } = await extract(t, app, preview);
    assert.doesNotMatch(contents.toString(), /nested\.json|previous-guest|guide\.js|A11YQUEST_TEST_SECCOMP/);
    const copy = structuredClone(site);
    if (mode === 'changed child') copy.scripts[child].body += '\n';
    const width = mode === 'computed' ? 1150 : mode === 'other branch' ? 800 : 1280;
    simulateInContainer(cwd, launch, width, copy);
    const run = replayExtraction(cwd);
    if (mode.startsWith('matching')) {
      const result = await run;
      assert.equal(result.unassisted.outcome, 'completed');
      assert.equal(result.unassisted.confirmed.length, 1);
      assert.equal(result.firstVisit.children, 1);
    } else {
      await assert.rejects(run, { code: 1, stdout: /^indeterminate / });
      const result = replayResult(cwd);
      if (mode === 'computed') {
        assert.equal(result.requestedModule, digest(new URL(child, start).href));
        assert.equal(result.unresolvedCalls, 14);
        assert.equal(result.boundary, 'unverified');
      } else assert.equal(result.scriptRule, mode === 'other branch' ? 'address' : 'response');
      assert.equal(result.requests, mode === 'changed child' ? 6 : 5);
      assert.equal(result.firstVisit.children, 0);
      assert.deepEqual(result.unassisted.confirmed, []);
    }
  }
  assert.equal(readFileSync(launch.executablePath + '.count', 'utf8'), '.'.repeat(1 + modes.length));
}
