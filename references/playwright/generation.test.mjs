import assert from 'node:assert/strict';
import { execFile, spawnSync } from 'node:child_process';
import { hash, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempDisposableSync, readFileSync, readdirSync, utimesSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { finalize, preview } from '../../skills/a11yquest-interview/scripts/review.mjs';
import { modelContext, reportSummary } from '../../skills/a11yquest-interview/scripts/share.mjs';
import { compile, compileGuest, render } from '../../skills/a11yquest-playwright/scripts/generate.mjs';
import { restrictRequests } from '../../skills/a11yquest-playwright/scripts/network.mjs';
import { chromium } from '../ilts-04/node_modules/@playwright/test/index.mjs';
import { start } from './document-transport.mjs';
import { definitions } from '../ilts-04/revisions.js';
import { site } from './site.mjs';

const generator = fileURLToPath(new URL('../../skills/a11yquest-playwright/scripts/generate.mjs', import.meta.url));
const dialog = { role: 'dialog', name: 'Pitch a storm story' };
function pitch(rev = 1) {
  const definition = structuredClone(definitions[rev - 1]);
  const draft = { environment: 'Public', goal: 'Change the pitch topic and cancel.',
    assumptions: [], questions: [], definition };
  const steps = [
    { path: 'prepare/open', control: { role: 'button', name: dialog.name }, shows: dialog },
    { path: 'prepare/choose', control: { role: 'combobox', name: 'Topic' }, within: dialog },
    { path: 'cancel', control: { role: 'button', name: 'Cancel' }, within: dialog, hides: dialog },
  ];
  return { draft, steps };
}

function inputs({ draft, steps }) {
  // Simulate the interview decision. It carries no execution permission.
  const record = finalize(draft, false, preview(draft).key);
  return [record, { reviewKey: record.review.key, steps }];
}

test('inspection and generation share ordered paths, sequence pins and reviewed values', () => {
  const [record, observation] = inputs(pitch());
  const first = compile(record, observation);
  const edited = compile(...inputs(pitch(2)));
  assert.deepEqual(compile(record).steps.map(s => s.path), ['prepare/open', 'prepare/choose', 'cancel']);
  assert.deepEqual(first.steps.map(s => s.input), ['click', 'selectOption', 'click']);
  assert.equal(first.steps[1].value, 'Media request');
  assert.equal(edited.steps[1].value, 'Product question');
  assert.deepEqual(first.steps[2], edited.steps[2]);
  assert.throws(() => compile(inputs(pitch(2))[0], observation), /exact reviewed revision/);
  record.draft.definition.journey.steps[1].target = 'Close';
  assert.throws(() => compile(record, observation), /explicit acceptance/);
});

test('reject missing, reordered, extra and conflicting observations', () => {
  for (const edit of [
    s => s.shift(), s => s.reverse(), s => s.push(s[2]), s => s[1].path = 'cancel',
    s => s[1].value = 'Product question', s => s[2].control.name = 'Close',
    s => s[0].control.name = 'Pitch', s => s[0].control.selector = '.first',
    s => delete s[1].within, s => s[1].within = { role: 'dialog', name: 'Different dialog' },
    s => delete s[0].shows, s => delete s[2].within, s => s[2].hides = { ...dialog, name: 'Other' },
    s => s[0].url = 'https://different.example/', s => s[0].url = 'https://u:p@ilovethunderstorms.com/',
    s => s[0].url = 'blob:https://ilovethunderstorms.com/not-a-web-page',
  ]) {
    const { draft, steps } = pitch();
    edit(steps);
    assert.throws(() => compile(...inputs({ draft, steps })));
  }
});

test('unsupported actions, private bindings and conflicting methods cannot silently fall back', () => {
  for (const edit of [
    j => j.start.conditions.push('Signed in'), j => j.variables.topic = { external: 'TEST_TOPIC' },
    j => j.steps[1].action = 'Send', j => j.steps[1].methods = ['Press Escape'],
    j => j.steps[1].target = 'Cancel subscription', j => j.stop.forbid.push('Click Cancel'),
    j => { j.steps[1].methods = ['Press Enter']; j.stop.forbid.push('Press Enter'); },
  ]) {
    const data = pitch();
    edit(data.draft.definition.journey);
    assert.throws(() => compile(...inputs(data)));
  }
});

test('a repair must reference an interrupted run of the same reviewed intent', () => {
  const [record, observed] = inputs(pitch());
  const prior = { run: '12ac428b-8a6c-4b1c-b99c-a23e5d942df4', scriptSha256: '1'.repeat(64),
    reviewKey: record.review.key, unassisted: { outcome: 'indeterminate' } };
  assert.throws(() => compile(record, observed, prior), /interrupted run/);
  assert.throws(() => compile(...inputs(pitch(2)), prior), /interrupted run/);
  prior.unassisted.outcome = 'completed';
  assert.throws(() => compile(record, observed, prior), /interrupted run/);
});

function workspace(t, project) {
  // Resolve the existing locked @playwright/test from the parent. npm ci in
  // references/ilts-04 is the only package install needed by these tests.
  const base = fileURLToPath(new URL('../ilts-04/results/', import.meta.url));
  mkdirSync(base, { recursive: true });
  const dir = mkdtempDisposableSync(join(base, 'generation-'));
  t.after(() => dir.remove());
  function generate(data, name, prior, limits) {
    const [record, observed] = inputs(data);
    writeFileSync(join(dir.path, 'reviewed.json'), JSON.stringify(record));
    writeFileSync(join(dir.path, 'observed.json'), JSON.stringify(observed));
    const args = [generator, 'reviewed.json', 'observed.json', name];
    if (data.publicGuest) args.push('--public-guest');
    if (project) {
      writeFileSync(join(dir.path, 'project.json'), JSON.stringify(project));
      args.push('--project', dir.path);
    }
    if (prior) args.push('--repair-of', prior);
    if (limits) {
      writeFileSync(join(dir.path, 'limits.json'), JSON.stringify(limits));
      args.push('--limits', 'limits.json');
    }
    const result = spawnSync(process.execPath, args, { cwd: dir.path, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    const { id, revision } = data.draft.definition.journey;
    const cwd = project ? join(dir.path, 'journeys', 'journey-' + id, 'revision-' + revision, 'version-' + name)
      : join(dir.path, name);
    const source = readFileSync(join(cwd, 'journey.spec.mjs'), 'utf8');
    const digest = hash('sha256', source);
    assert.ok(result.stdout.includes(digest));
    return { cwd, digest, source, root: dir.path, project: data.draft.project, account: data.draft.account,
      environment: data.draft.environment,
      origin: new URL(data.draft.definition.journey.start.url).origin, lowRisk: data.steps.map(s => s.path) };
  }
  return generate;
}

test('create new directories, escape page data and omit private interview context', t => {
  const generate = workspace(t);
  const data = pitch();
  const label = 'Open “$&” `quotes` " ); throw new Error(1); //';
  data.steps[0].control.name = label;
  data.draft.definition.sequences[0].steps[0].target = label;
  data.draft.clues = [{ source: 'description', text: 'PRIVATE-CANARY' }];
  const first = generate(data, 'one');
  assert.equal(first.digest, generate(data, 'two').digest);
  assert.ok(!first.source.includes('PRIVATE-CANARY'));
  assert.ok(first.source.includes(JSON.stringify(label)));
  assert.equal(spawnSync(process.execPath, ['--check', 'journey.spec.mjs'], { cwd: first.cwd }).status, 0);
  assert.throws(() => generate(data, 'one'), /unused output/);
});

function permit({ cwd, digest, project, environment, account, origin, lowRisk }, patch = {}) {
  const scope = { scriptSha256: digest, project, environment, account, signIn: account && true,
    origin, lowRisk, id: randomUUID(), ...patch };
  const bytes = JSON.stringify(scope);
  const file = join(cwd, scope.id + '.json');
  writeFileSync(file, bytes, { flag: 'wx', mode: 0o600 });
  return { A11YQUEST_SCOPE: file, A11YQUEST_RUN: hash('sha256', bytes) };
}

async function run(file, expected = 0, permission = permit(file), args = []) {
  const { cwd } = file;
  const cli = fileURLToPath(new URL('../ilts-04/node_modules/@playwright/test/cli.js', import.meta.url));
  const output = await promisify(execFile)(process.execPath, [cli, 'test', 'journey.spec.mjs',
    '--workers=1', '--retries=0', '--reporter=line', '--output', join(cwd, 'test-results'), ...args], {
    cwd, env: { ...process.env, A11YQUEST_SCOPE: '', A11YQUEST_BINDINGS: '', ...permission }, timeout: 45000,
  }).catch(error => error);
  assert.equal(output.code ?? 0, expected, output.stdout + output.stderr);
  assert.doesNotMatch(output.stdout + output.stderr, /PRIVATE-CANARY/);
  const path = join(cwd, 'runs');
  if (!existsSync(path)) return [];
  return readdirSync(path).filter(name => name.endsWith('.json')).map(name => {
    const file = join(path, name);
    return { file, report: JSON.parse(readFileSync(file)) };
  });
}

test('a digest mismatch makes no visit, then an ambiguous search stops until a scoped repair', async t => {
  const generate = workspace(t);
  const { url, requests } = await site(t, path => path === '/product' ? '<h1>Blue mug details</h1>' : path === '/' ?
    '<section aria-label="Catalog"><input type="search" aria-label="Search">' +
    '<button type="button" onclick="location.href=\'/results?q=\'+encodeURIComponent(document.querySelector(\'input\').value)">Search</button></section>' +
    '<button type="button" onclick="location.href=\'/wrong\'">Search</button>' :
    '<h1>Results for blue mugs</h1><a href="/product">Blue mug</a>');
  const task = {
    draft: { environment: 'Local', goal: 'Find blue mugs through the catalog search button.', questions: [], assumptions: [],
      definition: { format: 1, sequences: [], journey: { id: 'mugs', revision: 1,
        start: { url, conditions: ['Fresh guest session'] }, variables: { query: { value: 'blue mugs' } },
        steps: [
          { id: 'type', action: 'Enter', target: 'the Search field', value: { ref: 'query' }, outcome: 'Query entered' },
          { id: 'search', action: 'Activate', target: 'the Search button', methods: ['Use the Search button'], outcome: 'Results appear' },
          { id: 'product', action: 'Activate', target: 'Blue mug', outcome: 'Details appear' },
        ], stop: { after: 'product', forbid: ['Press Enter'] } } } },
    steps: [
      { path: 'type', control: { role: 'searchbox', name: 'Search' } },
      { path: 'search', control: { role: 'button', name: 'Search' }, shows: { role: 'heading', name: 'Results for blue mugs' }, url: url + 'results?q=blue%20mugs' },
      { path: 'product', control: { role: 'link', name: 'Blue mug' }, shows: { role: 'heading', name: 'Blue mug details' }, url: url + 'product' },
    ],
  };
  const original = generate(task, 'first');
  assert.deepEqual(await run({ ...original, digest: 'wrong' }, 1), []);
  assert.equal(requests.length, 0);
  const [{ file, report }] = await run(original, 1);
  assert.equal(report.unassisted.stoppedAt, 'search');
  assert.deepEqual(report.unassisted.confirmed, ['type']);
  assert.deepEqual(report.unassisted.unreached, ['product']);
  assert.equal(report.commandCount, 2);
  assert.deepEqual(requests, ['/']);

  task.steps[1].within = { role: 'region', name: 'Catalog' };
  const [record, mapping] = inputs(task);
  assert.throws(() => compile(record, mapping, report, { maxRepairs: 2 }), /increased/);
  assert.throws(() => compile(record, mapping, report, { maxRepairs: 0 }), /budget/);
  for (const edit of [
    s => s[1].url = url + 'wrong',
    s => s[2].shows.name = 'Something else',
    s => s[0].within = { role: 'region', name: 'Catalog' },
  ]) {
    const proposed = structuredClone(mapping);
    edit(proposed.steps);
    assert.throws(() => compile(record, proposed, report), /changes more/);
  }
  const repaired = generate(task, 'second', file);
  assert.throws(() => generate(task, 'another', file), /another repair/);
  const [{ report: success }] = await run(repaired);
  assert.deepEqual(success.unassisted.confirmed, ['type', 'search', 'product']);
  assert.equal(success.revalidation, 'completed');
  assert.equal(success.repairDepth, 1);
  assert.equal(success.repairOf.run, report.run);
  assert.equal(success.repairOf.scriptSha256, original.digest);
  assert.deepEqual(JSON.parse(readFileSync(file)), report);
  assert.deepEqual(requests, ['/', '/', '/results?q=blue%20mugs', '/product']);
  assert.deepEqual(success.events.flatMap(e => e.commands.value.map(c => c.input)), ['goto', 'fill', 'click', 'click']);
  assert.equal(success.events.flatMap(e => e.commands.value)[1].confirmedValue, 'blue mugs');
  assert.equal(success.modelCalls, 0);
});

test('an already selected topic stops before a change, with no Cancel or retries', async t => {
  const generate = workspace(t);
  const { url, requests } = await site(t, () =>
    '<button type="button" onclick="document.querySelector(\'dialog\').showModal()">Pitch a storm story</button>' +
    '<dialog aria-label="Pitch a storm story"><select aria-label="Topic"><option>Media request</option></select>' +
    '<button type="button" onclick="location.href=\'/wrong\'">Cancel</button></dialog>');
  const data = pitch();
  data.draft.definition.journey.start.url = url;
  const testFile = generate(data, 'unchanged');
  const [{ report }] = await run(testFile, 1);
  assert.deepEqual(report.unassisted, { outcome: 'indeterminate', confirmed: ['prepare/open'],
    stoppedAt: 'prepare/choose', reason: 'precondition', unreached: ['cancel'] });
  assert.equal(report.commandCount, 2);
  assert.deepEqual(requests, ['/']);
});

test('a reused destination cannot prove that the required action caused a transition', async t => {
  const generate = workspace(t);
  const { url, requests } = await site(t, () =>
    '<button type="button">Pitch a storm story</button><div role="dialog" aria-label="Pitch a storm story">Already open</div>');
  const data = pitch();
  data.draft.definition.journey.start.url = url;
  const file = generate(data, 'preexisting');
  const [{ report }] = await run(file, 1);
  assert.deepEqual(report.unassisted, { outcome: 'indeterminate', confirmed: [],
    stoppedAt: 'prepare/open', reason: 'precondition', unreached: ['prepare/choose', 'cancel'] });
  assert.equal(report.commandCount, 1);
  assert.deepEqual(requests, ['/']);
});

test('an option that immediately reverts is not committed, and Cancel remains unreached', async t => {
  const generate = workspace(t);
  const { url } = await site(t, () =>
    '<button type="button" onclick="document.querySelector(\'dialog\').showModal()">Pitch a storm story</button>' +
    '<dialog aria-label="Pitch a storm story"><select aria-label="Topic" onchange="this.selectedIndex=0">' +
    '<option>Story submission</option><option>Media request</option></select><button type="button">Cancel</button></dialog>');
  const data = pitch();
  data.draft.definition.journey.start.url = url;
  const [{ report }] = await run(generate(data, 'reset'), 1);
  assert.equal(report.commandCount, 3);
  assert.equal(report.events.at(-1).commands.value[0].dispatch, 'sent');
  assert.deepEqual(report.unassisted, { outcome: 'indeterminate', confirmed: ['prepare/open'],
    stoppedAt: 'prepare/choose', reason: 'outcome', unreached: ['cancel'] });
});

test('guest network policy stops third-party subrequests, redirects, writes and sockets', async t => {
  const generate = workspace(t);
  const thirdParty = await site(t, () => 'Unexpected request');
  const { url, requests } = await site(t, async (path, res) => {
    if (path === '/background') {
      // A same-origin background fetch can outlive the final assertion.
      await new Promise(resolve => setTimeout(resolve, 400));
      return 'Done';
    }
    if (path === '/redirect') {
      res.writeHead(302, { location: thirdParty.url + 'redirected' });
      return '';
    }
    return '<input type="search" aria-label="Search"><button type="button">Search</button>' +
      '<script>document.querySelector("button").onclick = async () => {' +
      'const value = document.querySelector("input").value;' +
      'const socket = new WebSocket("' + thirdParty.url.replace('http:', 'ws:') + 'socket");' +
      'await Promise.allSettled([fetch("' + thirdParty.url + 'image?q=" + value), fetch("/redirect"),' +
      'fetch("/post", { method: "POST" }), new Promise(resolve => socket.onclose = resolve)]);' +
      'fetch("/background");document.body.appendChild(document.createElement("h1")).textContent = "Finished";' +
      '}</script>';
  });
  const data = {
    draft: { environment: 'Local', goal: 'Search for a sample.', assumptions: [], questions: [],
      definition: { format: 1, sequences: [], journey: { id: 'sample', revision: 1,
        start: { url, conditions: ['Fresh guest session'] }, variables: { query: { value: 'sample' } },
        steps: [
          { id: 'type', action: 'Enter', target: 'Search', value: { ref: 'query' }, outcome: 'Query entered' },
          { id: 'search', action: 'Click', target: 'Search', outcome: 'Finished appears' },
        ], stop: { after: 'search', forbid: [] } } } },
    steps: [
      { path: 'type', control: { role: 'searchbox', name: 'Search' } },
      { path: 'search', control: { role: 'button', name: 'Search' }, shows: { role: 'heading', name: 'Finished' } },
    ],
  };
  const [{ report }] = await run(generate(data, 'restricted'));
  assert.equal(report.unassisted.outcome, 'completed');
  assert.equal(report.blockedRequests, 4);
  assert.deepEqual({ requests, thirdParty: thirdParty.requests },
    { requests: ['/', '/redirect', '/background'], thirdParty: [] });
});

test('prepared shutdown disposes a pending read with its guest and cannot dispatch a cancellation handler',
  { timeout: 15000 }, async t => {
    const reached = Promise.withResolvers();
    const release = Promise.withResolvers();
    const other = await site(t, () => 'Unexpected');
    const { url, requests } = await site(t, async path => {
      if (path === '/background') {
        reached.resolve();
        await release.promise;
      }
      return 'Ready';
    });
    const browser = await chromium.launch();
    t.after(() => browser.close());
    const context = await browser.newContext({ serviceWorkers: 'block' });
    const page = await context.newPage();
    const counts = { blockedRequests: 0 };
    await restrictRequests(page, new URL(url).origin, counts);
    await page.goto(url);
    const seen = [];
    page.on('request', request => seen.push(request.url()));
    try {
      await page.evaluate(external => {
        fetch('/background').catch(() => {
          fetch('/late');
          fetch(external);
        });
      }, other.url);
      await reached.promise;
      assert.deepEqual(seen, [url + 'background']);
      assert.deepEqual(requests, ['/', '/background']);
      // Force shutdown while route.fetch is pending. No timers or retries.
      await context.close();
      assert.ok(page.isClosed());
    } finally {
      release.resolve();
    }
    assert.deepEqual(seen, [url + 'background']);
    assert.deepEqual({ requests, other: other.requests }, { requests: ['/', '/background'], other: [] });
});

test('operator limits and screened observations fail closed', () => {
  const [record, observed] = inputs(pitch());
  for (const limits of [{ retries: 1 }, { maxCommands: '1' }, { maxRepeats: 0 },
    { timeoutMs: 121000 }, { maxRepairs: -1 }, { maxRepairs: 1.5 }, { maxCommands: null }]) {
    assert.throws(() => compile(record, observed, undefined, limits));
  }
  observed.steps[0].url = 'https://ilovethunderstorms.com/?token=private';
  assert.throws(() => compile(record, observed), /Withhold/);
});

test('review and script digest give no rights, scope is exact and a visit-only grant cannot be replayed', async t => {
  const { url, requests } = await site(t, () => '<h1>Welcome</h1>');
  const data = pitch();
  data.draft.definition.journey.start.url = url;
  const file = workspace(t)(data, 'boundary');
  for (const denied of [
    { A11YQUEST_RUN: file.digest },
    { A11YQUEST_RUN: inputs(data)[0].review.key },
    permit(file, { environment: 'test' }), permit(file, { origin: 'https://shop.example' }),
    permit(file, { lowRisk: ['cancel'] }), permit(file, { retries: 2 }),
    { ...permit(file), A11YQUEST_RUN: 'wrong' },
  ]) assert.deepEqual(await run(file, 1, denied), []);
  assert.deepEqual(requests, []);
  const grant = permit(file, { lowRisk: [] });
  const [{ report }] = await run(file, 1, grant);
  assert.equal(report.commandCount, 1);
  assert.equal(report.unassisted.reason, 'permission');
  assert.equal(report.unassisted.stoppedAt, 'prepare/open');
  assert.equal((await run(file, 1, grant)).length, 1);
  assert.deepEqual(requests, ['/']);
});

function buttonTask(url, label) {
  return {
    draft: { environment: 'Production', goal: 'Use ' + label, questions: [], assumptions: [],
      definition: { format: 1, sequences: [], journey: { id: 'demo', revision: 1,
        start: { url, conditions: ['Fresh guest session'] }, variables: {},
        steps: [{ id: 'next', action: 'Activate', target: label, outcome: 'Done' }],
        stop: { after: 'next', forbid: [] } } } },
    steps: [{ path: 'next', control: { role: 'button', name: label }, shows: { role: 'heading', name: 'Done' } }],
  };
}

test('public guest generation is explicit, limited to documents and independent of prepared shutdown', () => {
  assert.equal(hash('sha256', render({}).replaceAll('\r\n', '\n')),
    '93a03d3d575b058b51d7b046a7abf2b54568a740cf2e47b947e0a838dc6a8a96');
  const document = { guestPolicy: 1, environment: 'Public', start,
    steps: [{ control: { role: 'link', name: 'Read article' }, input: 'click', url: start + 'article',
      shows: { role: 'heading', name: 'Article' } }] };
  assert.equal(hash('sha256', render(document).replaceAll('\r\n', '\n')),
    '0c58e656d966c5def8b83971c5b000e6b82382cf07097a6bd2592854fafb2e5e');
  assert.throws(() => compileGuest(...inputs(pitch())), /document links/);
  for (const url of ['http://127.0.0.1/', 'https://internal.local/', start + '?data=private']) {
    const data = buttonTask(url, 'Read article');
    data.draft.environment = 'Public';
    data.steps[0].control.role = 'link';
    data.steps[0].url = url + 'article';
    assert.throws(() => compileGuest(...inputs(data)));
  }
});

test('only the public link scope accepts additional named observation roles', () => {
  const data = buttonTask(start, 'Read article');
  data.draft.environment = 'Public';
  const [step] = data.steps;
  step.control.role = 'link';
  step.url = start + 'article';
  for (const role of ['article', 'banner', 'complementary', 'contentinfo', 'listitem', 'search', 'toolbar']) {
    step.within = { role, name: 'Library' };
    assert.throws(() => compile(...inputs(data)), /Unsupported control or context/);
    assert.deepEqual(compileGuest(...inputs(data)).steps[0].within, step.within);
  }
  for (const within of [{ role: 'link', name: 'Library' }, { role: 'listitem', name: '' }]) {
    step.within = within;
    assert.throws(() => compileGuest(...inputs(data)));
  }
  delete step.within;
  step.shows = { role: 'listitem', name: 'Library' };
  assert.throws(() => compileGuest(...inputs(data)), /Unsupported control or context/);
});

test('standalone public replay pins each authorized link and rejects a changed address', async t => {
  const data = buttonTask(start, 'Read article');
  data.publicGuest = true;
  data.draft.environment = 'Public';
  data.steps[0].control.role = 'link';
  data.steps[0].url = start + 'article';
  data.steps[0].shows.name = 'Article';
  const generate = workspace(t);
  const transport = new URL('document-transport.mjs', import.meta.url);
  for (const mode of ['full', 'start-only', 'changed']) {
    const file = generate(data, mode);
    assert.ok(file.source.includes('protectGuest'));
    // Preload synthetic responses in the test worker only. The generated
    // script has no bypass switch, credentials or external helper imports.
    writeFileSync(join(file.cwd, 'offline.mjs'), `
      import { mock } from 'node:test';
      import { transport } from ${JSON.stringify(transport.href)};
      const state = transport(mock);
      if (${mode === 'changed'}) state.onRequest = () => { state.answers = ['127.0.0.1']; };
    `);
    const scope = permit(file, mode === 'start-only' ? { lowRisk: [] } : {});
    const permission = { ...scope, NODE_OPTIONS: '--import=./offline.mjs' };
    if (mode === 'full') {
      const stale = permit(file);
      utimesSync(stale.A11YQUEST_SCOPE, 1, 1);
      assert.deepEqual(await run(file, 1, { ...permission, ...stale }), []);
    }
    const [{ report }] = await run(file, mode === 'full' ? 0 : 1, permission);
    assert.equal(report.requests, mode === 'full' ? 2 : 1);
    assert.equal(report.unassisted.outcome, mode === 'full' ? 'completed' : 'indeterminate');
    if (mode !== 'full') assert.equal(report.unassisted.stoppedAt, 'next');
    if (mode === 'start-only') assert.equal((await run(file, 1, permission)).length, 1);
  }
});

test('production consequences and native submissions stop even when included in the prefix', async t => {
  const generate = workspace(t);
  for (const [label, type] of [['Place order', 'button'], ['Send message', 'button'], ['Continue', 'submit']]) {
    const { url, requests } = await site(t, () =>
      '<form action="/sent"><button type="' + type + '" onclick="location.href=\'/sent\'">' + label + '</button></form>');
    const [{ report }] = await run(generate(buttonTask(url, label), label), 1);
    assert.equal(report.unassisted.reason, 'permission');
    assert.equal(report.commandCount, 1);
    assert.deepEqual(requests, ['/']);
  }
});

test('fresh contexts discard session state and persist only matching control identities', async t => {
  const { url, requests } = await site(t, () =>
    '<h1>PRIVATE-CANARY</h1><input autofocus aria-label="PRIVATE-CANARY">' +
    '<a href="?token=PRIVATE-CANARY">Some other link</a>' +
    '<button type="button" onclick="document.querySelector(\'h1\').textContent=\'Done\'">Next</button>' +
    '<script>if(document.cookie || localStorage.length) location.href="/unexpected";' +
    'document.cookie="session=PRIVATE-CANARY"; localStorage.setItem("token","PRIVATE-CANARY")</script>');
  const file = workspace(t)(buttonTask(url, 'Next'), 'sessions');
  await run(file);
  const runs = await run(file);
  assert.equal(runs.length, 2);
  for (const { report } of runs) {
    assert.doesNotMatch(JSON.stringify(report), /PRIVATE-CANARY/);
    assert.ok(report.events.at(-1).browserState.value.aria.some(item => item.name === 'Done'));
  }
  assert.deepEqual(requests, ['/', '/']);
});

test('a repair cannot extend permission and a still ambiguous match stays interrupted', async t => {
  const generate = workspace(t);
  const opener = '<button type="button" onclick="location.href=\'/wrong\'">Pitch a storm story</button>';
  const { url, requests } = await site(t, () => '<section aria-label="News">' + opener + opener + '</section>');
  const task = pitch();
  task.draft.definition.journey.start.url = url;
  const file = generate(task, 'ambiguous');
  const restricted = { lowRisk: ['prepare/open'] };
  const [first] = await run(file, 1, permit(file, restricted));
  assert.equal(first.report.unassisted.reason, 'identity');
  task.steps[0].within = { role: 'region', name: 'News' };
  const edited = join(file.cwd, 'edited.json');
  writeFileSync(edited, JSON.stringify({ ...first.report, authorizedSteps: 3 }));
  assert.throws(() => generate(task, 'tampered', edited), /unchanged private result/);
  const repaired = generate(task, 'scoped', first.file);
  assert.deepEqual(await run(repaired, 1), []);
  assert.deepEqual(requests, ['/']);
  const [next] = await run(repaired, 1, permit(repaired, restricted));
  assert.equal(next.report.revalidation, 'incomplete');
  assert.equal(next.report.commandCount, 1);
  assert.equal(next.report.unassisted.reason, 'identity');
  assert.throws(() => generate(task, 'again', next.file), /budget/);
  assert.deepEqual(JSON.parse(readFileSync(first.file)), first.report);
  assert.deepEqual(requests, ['/', '/']);
});

test('command, loop and time limits retain the attempted commands and stop subsequent steps', async t => {
  const generate = workspace(t);
  const { url } = await site(t, () => '<input type="search" aria-label="Search">');
  const task = buttonTask(url, 'Search');
  const journey = task.draft.definition.journey;
  journey.variables = { query: { value: 'sample' } };
  journey.steps = ['first', 'next'].map(id => ({ id, action: 'Enter', target: 'Search',
    value: { ref: 'query' }, outcome: 'Query entered' }));
  task.steps = journey.steps.map(({ id }) => ({ path: id, control: { role: 'searchbox', name: 'Search' } }));
  for (const [limits, reason, count] of [[{ maxCommands: 1 }, 'command limit', 1], [{ maxRepeats: 1 }, 'loop limit', 2]]) {
    const [{ report }] = await run(generate(task, reason, undefined, limits), 1);
    assert.equal(report.unassisted.reason, reason);
    assert.equal(report.commandCount, count);
  }
  const slow = generate(buttonTask(url, 'Missing'), 'deadline', undefined, { timeoutMs: 500 });
  const [{ report }] = await run(slow, 1);
  assert.equal(report.unassisted.reason, 'timeout');
  assert.equal(report.commandCount, 1);
});

test('failed value checks withhold the unexpected value and raw browser diagnostics', async t => {
  const { url } = await site(t, () =>
    '<input type="search" aria-label="Search" oninput="this.value=\'PRIVATE-CANARY\'">');
  const task = buttonTask(url, 'Search');
  const journey = task.draft.definition.journey;
  journey.variables = { query: { value: 'sample' } };
  journey.steps = [{ id: 'next', action: 'Enter', target: 'Search', value: { ref: 'query' }, outcome: 'Query entered' }];
  task.steps = [{ path: 'next', control: { role: 'searchbox', name: 'Search' } }];
  const file = workspace(t)(task, 'unexpected-value');
  const [{ report }] = await run(file, 1);
  assert.equal(report.unassisted.reason, 'outcome');
  assert.doesNotMatch(JSON.stringify(report), /PRIVATE-CANARY|confirmedValue/);
  for (const path of readdirSync(join(file.cwd, 'test-results'), { recursive: true })) {
    if (path.endsWith('.md')) assert.doesNotMatch(readFileSync(join(file.cwd, 'test-results', path), 'utf8'), /PRIVATE-CANARY/);
  }
});

function catalog(url) {
  return {
    format: 1, id: 'shop', data: { query: { value: 'blue mugs' } },
    environments: {
      qa: {
        origin: new URL(url).origin, login: { path: '/session', identity: 'Current account' },
        accounts: {
          buyer: { username: { external: 'BUYER_USER' }, password: { external: 'BUYER_PASSWORD' } },
          seller: { username: { external: 'SELLER_USER' }, password: { external: 'SELLER_PASSWORD' } },
        },
      },
      public: { origin: 'https://example.org' },
    },
  };
}

function accountTask(url, account = 'buyer') {
  const data = buttonTask(url, 'Next');
  Object.assign(data.draft, { project: 'shop', environment: 'qa', account });
  const journey = data.draft.definition.journey;
  journey.start.conditions = ['Fresh test account session'];
  journey.id = account + '-demo';
  data.steps[0].url = url + 'done';
  return data;
}

function authorize(file, scope = {}, patch = {}) {
  const { project, environment, account, origin } = file;
  const key = account.toUpperCase();
  const values = { [key + '_USER']: 'PRIVATE-CANARY-' + account, [key + '_PASSWORD']: 'PRIVATE-CANARY-&=' + account };
  const path = join(file.root, randomUUID() + '.json');
  writeFileSync(path, JSON.stringify({ project, environment, account, origin, values, ...patch }),
    { flag: 'wx', mode: 0o600 });
  return { ...permit(file, scope), A11YQUEST_BINDINGS: path };
}

async function accountSite(t, options = {}) {
  const logins = [];
  const server = await site(t, async (path, res, req) => {
    if (path === '/session') {
      let body = '';
      for await (const chunk of req) body += chunk;
      const data = new URLSearchParams(body);
      const id = ['buyer', 'seller'].find(account => data.get('username') === 'PRIVATE-CANARY-' + account &&
        data.get('password') === 'PRIVATE-CANARY-&=' + account);
      logins.push({ id, method: req.method, reused: !!req.headers.cookie });
      if (options.redirect) res.writeHead(302, { location: options.redirect });
      else if (!id || options.deny) res.statusCode = 403;
      else if (!options.noCookie) res.setHeader('set-cookie', 'sid=PRIVATE-CANARY-' + id + '; HttpOnly; Path=/');
      return 'PRIVATE-CANARY';
    }
    const id = options.wrong || (options.switchAtResult && path === '/done')
      ? 'other' : req.headers.cookie?.split('-').at(-1);
    const button = '<button type="button" onclick="location.href=\'/done\'">Next</button>';
    const marker = '<div role="status" aria-label="Current account">' + id + '</div>';
    return marker + '<p>PRIVATE-CANARY</p>' + (path === '/done' ? '<h1>Done</h1>' :
      '<section aria-label="Catalog">' + button + '</section>' + (options.duplicate ? button : ''));
  });
  return { ...server, logins };
}

test('project accounts use the reviewed identity and fresh isolated sessions without exporting secrets', async t => {
  const { url, requests, logins } = await accountSite(t);
  const generate = workspace(t, catalog(url));
  const buyer = generate(accountTask(url), 'first');
  const seller = generate(accountTask(url, 'seller'), 'first');
  assert.doesNotMatch(buyer.source, /SELLER_USER|PRIVATE-CANARY|blue mugs|example\.org/);
  assert.match(buyer.source, /BUYER_PASSWORD/);
  assert.notEqual(buyer.cwd, seller.cwd);
  await run(buyer, 0, authorize(buyer));
  const [sale] = await run(seller, 0, authorize(seller));
  const purchases = await run(buyer, 0, authorize(buyer));
  assert.equal(purchases.length, 2);
  assert.equal(sale.report.account, 'seller');
  for (const { report } of purchases) {
    assert.equal(report.account, 'buyer');
    assert.equal(report.project, 'shop');
    assert.equal(report.startingState, 'verified');
    assert.deepEqual(report.events.flatMap(e => e.commands.value.map(c => c.input)), ['signIn', 'goto', 'click']);
    assert.doesNotMatch(JSON.stringify(report), /PRIVATE-CANARY|BUYER_PASSWORD/);
    assert.doesNotMatch(JSON.stringify(reportSummary(report)), /buyer|shop|PRIVATE-CANARY/);
  }
  assert.deepEqual(logins, ['buyer', 'seller', 'buyer'].map(id => ({ id, method: 'POST', reused: false })));
  assert.deepEqual(requests, Array(3).fill(['/session', '/', '/done']).flat());
});


test('project review binds account and environment and rejects unsafe configuration or drift', () => {
  const url = 'https://qa.example.org/';
  const task = accountTask(url);
  for (const materialOnly of [true, false]) {
    const { summary } = preview(task.draft, materialOnly);
    assert.match(summary, /Project shop, environment qa/);
    assert.match(summary, /test account buyer/);
    assert.doesNotMatch(summary, /BUYER_PASSWORD/);
  }
  const [record, observed] = inputs(task);
  assert.throws(() => compile(record, observed));
  const plan = (project, options = {}) => compile(record, observed, undefined, options, project);
  for (const edit of [
    p => p.id = 'different', p => delete p.environments.qa, p => delete p.environments.qa.accounts.buyer,
    p => p.environments.qa.origin = 'https://elsewhere.example.org',
    p => p.environments.qa.login.identityRole = 'password',
    p => p.environments.qa.login.path = '//example.org/signin',
    p => p.environments.qa.login.path = '/session?token=private',
    p => p.environments.qa.accounts.buyer.username = { value: 'literal' },
    p => p.environments.qa.accounts.buyer.password = { value: 'literal' },
    p => p.environments.qa.accounts.seller.password.external = 'BUYER_PASSWORD',
    p => p.environments.qa.storageState = 'session.json',
  ]) {
    const project = catalog(url);
    edit(project);
    assert.throws(() => plan(project));
  }
  assert.throws(() => plan(catalog(url), { maxCommands: 1 }));
  assert.throws(() => modelContext(catalog(url), 'Provider'));
  assert.throws(() => modelContext({ purpose: 'mapping', observations: ['username=PRIVATE-CANARY'] }, 'Provider'));
  const unsafe = structuredClone(task.draft);
  unsafe.definition.journey.variables.username = { value: 'PRIVATE-CANARY' };
  assert.throws(() => preview(unsafe), /Withhold/);
  assert.throws(() => modelContext({ purpose: 'mapping', account: 'buyer' }, 'Provider'));
  assert.throws(() => modelContext({ purpose: 'mapping', values: { BUYER_USER: 'private' } }, 'Provider'));
  assert.throws(() => preview({ ...task.draft, account: 'buyer@example.org' }));
  assert.throws(() => preview({ ...task.draft, project: '../other' }));
  assert.throws(() => preview({ ...task.draft, account: undefined }));
  record.draft.account = 'seller';
  assert.throws(() => plan(catalog(url)), /acceptance/);
});

test('project history pins reviews, preserves shared literals, and keeps guest visits independent', async t => {
  const { url, requests } = await site(t, () =>
    '<input aria-label="Search" type="search"><p>PRIVATE-CANARY</p>');
  const task = buttonTask(url, 'Search');
  Object.assign(task.draft, { project: 'shop', environment: 'qa' });
  const journey = task.draft.definition.journey;
  journey.variables = { query: { value: 'blue mugs' } };
  journey.steps = [{ id: 'next', action: 'Enter', target: 'Search', value: { ref: 'query' }, outcome: 'Query entered' }];
  task.steps = [{ path: 'next', control: { role: 'searchbox', name: 'Search' } }];
  const project = catalog(url);
  const generate = workspace(t, project);
  assert.throws(() => generate(task, '../outside'), /alias/);
  const first = generate(task, 'original');
  assert.doesNotMatch(first.source, /BUYER_USER|SELLER_PASSWORD/);
  assert.deepEqual(await run(first, 1, permit(first, { project: undefined })), []);
  const [result] = await run(first);
  assert.equal(result.report.project, 'shop');
  assert.deepEqual(requests, ['/']);
  project.data.query.value = 'green mugs';
  assert.throws(() => generate(task, 'stale'), /shared test data/);
  journey.variables.query.value = 'green mugs';
  assert.throws(() => generate(task, 'conflict'), /new revision/);
  journey.parent = { id: journey.id, revision: 1 };
  journey.revision++;
  const next = generate(task, 'original');
  assert.notEqual(first.cwd, next.cwd);
  assert.match(first.source, /blue mugs/);
  assert.match(next.source, /green mugs/);
  assert.deepEqual(JSON.parse(readFileSync(result.file)), result.report);
});

test('foreign or incomplete permissions and private bindings cannot start account setup', async t => {
  const { url, requests } = await accountSite(t);
  const file = workspace(t, catalog(url))(accountTask(url), 'first');
  for (const patch of [{ project: 'other' }, { account: 'seller' }, { environment: 'public' }, { signIn: false }]) {
    assert.deepEqual(await run(file, 1, authorize(file, patch)), []);
  }
  for (const patch of [{ project: 'other' }, { account: 'seller' }, { origin: 'https://example.org' },
    { environment: 'public' }, { values: { BUYER_USER: 'PRIVATE-CANARY' } }, { values: {} }]) {
    const results = await run(file, 1, authorize(file, {}, patch));
    assert.ok(results.every(({ report }) => report.commandCount === 0 &&
      report.startingState === 'unverified' && report.unassisted.reason === 'account bindings'));
  }
  const missing = await run(file, 1, permit(file));
  assert.equal(missing.length, 7);
  assert.deepEqual(requests, []);
});

test('account verification stops on rejected login, absent cookies, redirects or mismatched identity', async t => {
  const other = await site(t, () => 'unexpected');
  for (const options of [{ deny: true }, { noCookie: true }, { redirect: other.url }, { wrong: true }]) {
    const { url, requests } = await accountSite(t, options);
    const file = workspace(t, catalog(url))(accountTask(url), 'first');
    const [{ report }] = await run(file, 1, authorize(file));
    assert.equal(report.startingState, 'unverified');
    assert.equal(report.unassisted.stoppedAt, 'setup');
    assert.deepEqual(report.unassisted.unreached, ['next']);
    assert.deepEqual(requests, options.wrong ? ['/session', '/'] : ['/session']);
    assert.doesNotMatch(JSON.stringify(report), /PRIVATE-CANARY/);
    assert.throws(() => compile(...inputs(accountTask(url)), report, {}, catalog(url)), /interrupted run/);
    const diagnostics = join(file.cwd, 'test-results');
    for (const path of readdirSync(diagnostics, { recursive: true })) {
      if (path.endsWith('.md')) assert.doesNotMatch(readFileSync(join(diagnostics, path), 'utf8'), /PRIVATE-CANARY/);
    }
  }
  assert.deepEqual(other.requests, []);
});

test('project repairs require a fresh grant and a run from the same private history', async t => {
  const { url, logins } = await accountSite(t, { duplicate: true });
  const task = accountTask(url);
  const project = catalog(url);
  const generate = workspace(t, project);
  const initial = generate(task, 'first');
  const grant = authorize(initial);
  const [prior] = await run(initial, 1, grant);
  assert.equal(prior.report.unassisted.reason, 'identity');
  task.steps[0].within = { role: 'region', name: 'Catalog' };
  assert.throws(() => workspace(t, project)(task, 'fork', prior.file), /this project revision/);
  const repaired = generate(task, 'second', prior.file);
  assert.deepEqual(await run(repaired, 1, grant), []);
  const [{ report }] = await run(repaired, 0, authorize(repaired));
  assert.equal(report.revalidation, 'completed');
  assert.equal(report.repairOf.run, prior.report.run);
  assert.equal(logins.length, 2);
  assert.ok(logins.every(entry => !entry.reused));
  assert.deepEqual(JSON.parse(readFileSync(prior.file)), prior.report);
});

test('account sessions refuse trace capture and stop when identity changes during a journey', async t => {
  const { url, requests } = await accountSite(t, { switchAtResult: true });
  const task = accountTask(url);
  const file = workspace(t, catalog(url))(task, 'first');
  assert.deepEqual(await run(file, 1, authorize(file), ['--trace=on']), []);
  assert.deepEqual(requests, []);
  const [{ report }] = await run(file, 1, authorize(file));
  assert.equal(report.startingState, 'verified');
  assert.equal(report.unassisted.reason, 'account identity');
  assert.equal(report.unassisted.stoppedAt, 'next');
  assert.deepEqual(report.unassisted.confirmed, []);
  assert.deepEqual(requests, ['/session', '/', '/done']);
});
