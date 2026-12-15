import assert from 'node:assert/strict';
import { execFile, spawnSync } from 'node:child_process';
import { hash } from 'node:crypto';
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
  assert.equal(compile(record, observed, prior).repairOf.run, prior.run);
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
  function generate(data, name, prior) {
    const [record, observed] = inputs(data);
    writeFileSync(join(dir.path, 'reviewed.json'), JSON.stringify(record));
    writeFileSync(join(dir.path, 'observed.json'), JSON.stringify(observed));
    const args = [generator, 'reviewed.json', 'observed.json', name];
    if (prior) args.push('--repair-of', prior);
    const result = spawnSync(process.execPath, args, { cwd: dir.path, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    const cwd = join(dir.path, name);
    const source = readFileSync(join(cwd, 'journey.spec.mjs'), 'utf8');
    const digest = hash('sha256', source);
    assert.ok(result.stdout.includes(digest));
    return { cwd, digest, source };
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

async function run({ cwd, digest }, expected = 0) {
  const cli = fileURLToPath(new URL('../ilts-04/node_modules/@playwright/test/cli.js', import.meta.url));
  const output = await promisify(execFile)(process.execPath, [cli, 'test', 'journey.spec.mjs',
    '--workers=1', '--retries=0', '--reporter=line'], {
    cwd, env: { ...process.env, A11YQUEST_RUN: digest }, timeout: 45000,
  }).catch(error => error);
  assert.equal(output.code ?? 0, expected, output.stdout + output.stderr);
  const path = join(cwd, 'runs');
  if (!existsSync(path)) return [];
  return readdirSync(path).map(name => {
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
  const repaired = generate(task, 'second', file);
  const [{ report: success }] = await run(repaired);
  assert.deepEqual(success.unassisted.confirmed, ['type', 'search', 'product']);
  assert.equal(success.repairOf.run, report.run);
  assert.equal(success.repairOf.scriptSha256, original.digest);
  assert.deepEqual(JSON.parse(readFileSync(file)), report);
  assert.deepEqual(requests, ['/', '/', '/results?q=blue%20mugs', '/product']);
  assert.deepEqual(success.events.flatMap(e => e.commands.value.map(c => c.input)), ['goto', 'fill', 'click', 'click']);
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
