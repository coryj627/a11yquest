import assert from 'node:assert/strict';
import { execFile, spawnSync } from 'node:child_process';
import { hash, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempDisposableSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { finalize, preview } from '../../skills/a11yquest-interview/scripts/review.mjs';
import { compile } from '../../skills/a11yquest-playwright/scripts/generate.mjs';
import { definitions } from '../ilts-04/revisions.js';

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

function workspace(t) {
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
    if (prior) args.push('--repair-of', prior);
    if (limits) {
      writeFileSync(join(dir.path, 'limits.json'), JSON.stringify(limits));
      args.push('--limits', 'limits.json');
    }
    const result = spawnSync(process.execPath, args, { cwd: dir.path, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    const cwd = join(dir.path, name);
    const source = readFileSync(join(cwd, 'journey.spec.mjs'), 'utf8');
    const digest = hash('sha256', source);
    assert.ok(result.stdout.includes(digest));
    return { cwd, digest, source, environment: data.draft.environment,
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

async function site(t, serve) {
  const requests = [];
  const server = createServer(async (req, res) => {
    requests.push(req.url);
    res.setHeader('content-type', 'text/html; charset=utf-8');
    res.end(await serve(req.url, res));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  return { requests, url: 'http://127.0.0.1:' + server.address().port + '/' };
}

function permit({ cwd, digest, environment, origin, lowRisk }, patch = {}) {
  const scope = { scriptSha256: digest, environment, origin, lowRisk, id: randomUUID(), ...patch };
  const bytes = JSON.stringify(scope);
  const file = join(cwd, scope.id + '.json');
  writeFileSync(file, bytes, { flag: 'wx', mode: 0o600 });
  return { A11YQUEST_SCOPE: file, A11YQUEST_RUN: hash('sha256', bytes) };
}

async function run(file, expected = 0, permission = permit(file)) {
  const { cwd } = file;
  const cli = fileURLToPath(new URL('../ilts-04/node_modules/@playwright/test/cli.js', import.meta.url));
  const output = await promisify(execFile)(process.execPath, [cli, 'test', 'journey.spec.mjs',
    '--workers=1', '--retries=0', '--reporter=line', '--output', join(cwd, 'test-results')], {
    cwd, env: { ...process.env, A11YQUEST_SCOPE: '', ...permission }, timeout: 45000,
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
  assert.equal(report.blockedRequests, 4);
  assert.deepEqual(requests, ['/', '/redirect', '/background']);
  assert.deepEqual(thirdParty.requests, []);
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
