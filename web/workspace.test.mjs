import assert from 'node:assert/strict';
import childProcess, { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import { syncBuiltinESMExports } from 'node:module';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { extract, replayExtraction, temporary } from '../references/playwright/zip.mjs';
import { site } from '../references/playwright/site.mjs';
import test from 'node:test';
import { finalize, preview as review } from '../skills/a11yquest-interview/scripts/review.mjs';
import { Problem, propose } from './author.mjs';
import { serve } from './server.mjs';
import { sites } from './sites.mjs';
import { workspace } from './workspace.mjs';

const [pitch, books] = sites;
const input = site => ({ url: site.url, brief: site.example.join('\n') });
const approve = async (app, request) => app('approve', { token: (await app('preview', request)).approve });

test('private journey names stay with the selected review, never the prepared route or ZIP', async t => {
  const root = temporary(t);
  const app = workspace(root);
  const first = await app('preview', { ...input(pitch), privateName: '  Meadow North  ' });
  const other = await app('preview', { ...input(pitch), privateName: 'Meadow South' });
  assert.equal(first.privateName, 'Meadow North');
  const south = await app('approve', { token: other.approve });
  const north = await app('approve', { token: first.approve });
  const change = { ...input(pitch), source: north.key, brief: 'Open the pitch form\nProduct question\nCancel' };
  await assert.rejects(app('preview', { ...change, privateName: 'Meadow South' }), /name/i);
  const revised = await approve(app, change);
  const restored = workspace(root);
  for (const item of [north, south, revised]) {
    const { key, revision } = item;
    const expected = item === south ? 'Meadow South' : 'Meadow North';
    assert.equal(item.privateName, expected);
    const entry = (await restored('home')).saved.find(s => s.key === key);
    assert.equal(entry.privateName, expected);
    assert.equal(entry.name, pitch.name);
    assert.equal((await restored('open', { key })).privateName, expected);
    const preview = await restored('export', { key });
    assert.equal(preview.privateName, expected);
    assert.equal(preview.revision, revision);
    assert.match(preview.filename, /^story-pitch-revision-[12]-[a-f0-9]{10}\.zip$/);
    assert.ok(!(await extract(t, restored, preview)).contents.includes('Meadow'));
  }
  for (const file of readdirSync(root).filter(name => name.endsWith('.json'))) {
    const { privateName, ...record } = JSON.parse(readFileSync(join(root, file)));
    assert.doesNotMatch(JSON.stringify(record), /Meadow/);
  }
});

test('blank names use the normal label and invalid names never echo back', async t => {
  const app = workspace(temporary(t));
  const saved = await approve(app, { ...input(books), privateName: '   ' });
  assert.equal(saved.name, books.name);
  assert.equal(saved.privateName, undefined);
  for (const privateName of [null, ['Meadow'], 'Meadow\nWest', 'Meadow\u202e', 'Meadow'.repeat(21)]) {
    await assert.rejects(app('preview', { ...input(books), privateName }), error =>
      error instanceof Problem && error.field === 'privateName' && !error.message.includes('Meadow'));
  }
});

test('ZIP names identify the public task, revision and same-task copies without private input', async t => {
  const root = temporary(t);
  const app = workspace(root);
  const saved = await approve(app, input(pitch));
  assert.ok(!('guestMode' in saved));
  assert.throws(() => app.handoff(saved.key), /expired/);
  const edit = await approve(app, { ...input(pitch), source: saved.key, brief: 'Open the pitch form\nProduct question\nCancel' });
  const other = await approve(app, input(books));
  const copy = await approve(app, input(pitch));
  const first = await app('export', saved);
  const second = await app('export', edit);
  const catalog = await app('export', other);
  assert.match(first.filename, /^story-pitch-revision-1-[a-f0-9]{10}\.zip$/);
  assert.equal(second.filename, first.filename.replace('revision-1', 'revision-2'));
  assert.match(catalog.filename, /^book-search-revision-1-[a-f0-9]{10}\.zip$/);
  assert.notEqual((await app('export', copy)).filename, first.filename);
  const reopened = await workspace(root)('export', saved);
  assert.equal(reopened.filename, first.filename);
  assert.equal(reopened.sha256, first.sha256);
  assert.ok(!catalog.inventory.some(path => path.startsWith('native-reference/')));
  const { cwd } = await extract(t, app, first);
  assert.match(execFileSync(process.execPath, ['native-reference/revisions.js'], { cwd, encoding: 'utf8' }), /Media request/);
});

test('a missing ZIP tool gives setup guidance and keeps the saved revision', async t => {
  const app = workspace(temporary(t));
  const saved = await approve(app, input(books));
  for (const [missing, hint] of [['zip', 'Info-ZIP'], ['tar', 'system tar']]) {
    const mock = t.mock.method(childProcess, 'execFileSync', command => {
      if (command === 'tar' && missing === 'zip') return 'tar (GNU tar)';
      throw Object.assign(new Error('PRIVATE-CANARY'), { code: 'ENOENT', path: command });
    });
    syncBuiltinESMExports();
    try {
      await assert.rejects(app('export', saved), error =>
        error instanceof Problem && error.message.includes(hint) && !error.message.includes('PRIVATE-CANARY'));
    } finally {
      mock.mock.restore();
      syncBuiltinESMExports();
    }
  }
  assert.match((await app('export', saved)).filename, /^book-search-revision-1-/);
});

test('match whole steps, keep order and resolve ambiguous values before approval', () => {
  for (const brief of ["Don't open the story pitch form", 'Open the story pitch form then submit', 'Cancel']) {
    assert.equal(propose({ url: pitch.url, brief }).question.index, 0);
  }
  const question = propose({ url: pitch.url, brief: '1. Open the story pitch form\n2. Change Topic' }).question;
  assert.deepEqual(question.options, ['Change Topic to Media request', 'Change Topic to Product question', 'Change Topic to Sponsorship']);
  assert.throws(() => propose({ url: books.url, brief: 'me@example.com' }), /private/);
  assert.throws(() => propose({ url: books.url + '?auth=private', brief: 'Travel' }), /address/);
  assert.throws(() => propose({ url: books.url, brief: input(books).brief + '\nAdd to basket' }), /beyond/);
  assert.equal(propose({ url: pitch.url, brief: 'Pitch a storm story' }).reader, undefined);
});

test('reviewed button phrases preserve the route, checks and scope without guessing other actions', async t => {
  const app = workspace(temporary(t));
  const original = await app('preview', input(pitch));
  for (const [open, cancel] of [
    ['Activate the pitch button', 'Activate Cancel'],
    ['1. Activate the story pitch button', '3. Press the Cancel button.'],
    ['Press Pitch a storm story', 'Click Cancel'],
    ['Click the story pitch button', 'ACTIVATE   CANCEL!'],
  ]) {
    const plan = await app('preview', { url: pitch.url, brief: [open, 'Media request', cancel].join('\n') });
    assert.deepEqual(plan.steps, original.steps);
    assert.deepEqual(plan.forbid, original.forbid);
    assert.equal(plan.reader, 'pitch');
    assert.equal(plan.run, undefined);
  }
  for (const line of ["Don't activate Cancel", 'Activate Cancel then submit', 'Click Close', 'Press Cancel or Close']) {
    const pending = await app('preview', { url: pitch.url, brief: 'Open the pitch form\nMedia request\n' + line });
    assert.equal(pending.question.index, 2);
    assert.equal(pending.approve, undefined);
  }
  const collision = { ...pitch, actions: [...pitch.actions, { ...pitch.actions[0], id: 'other',
    label: 'Another action', aliases: ['Activate the pitch button'] }] };
  const ambiguous = propose({ url: pitch.url, brief: 'Activate the pitch button' }, undefined, [collision]);
  assert.equal(ambiguous.question.options.length, 2);
  assert.equal(ambiguous.question.previous, undefined);
  assert.equal(propose({ url: books.url, brief: 'Press Travel' }).question.index, 0);
  assert.deepEqual((await app('home')).saved, []);
});

test('show the last prepared result even for an exact repeat, without dropping or approving any line', async t => {
  const app = workspace(temporary(t));
  const { label, outcome } = pitch.actions[0];
  for (const line of ['Dialog appears', 'The form loads', outcome, 'A confirmation email arrives']) {
    const brief = ['Activate the pitch button', line, 'Media request', 'Activate Cancel'].join('\n');
    const pending = await app('preview', { url: pitch.url, brief });
    assert.equal(pending.approve, undefined);
    assert.equal(pending.question.index, 1);
    assert.deepEqual(pending.question.previous, { label, outcome });
    assert.deepEqual(pending.question.tasks, brief.split('\n'));
  }
  await assert.rejects(app('preview', { url: pitch.url, brief: input(pitch).brief + '\nI need a receipt' }),
    error => error instanceof Problem && error.step === 4 && /dialog closes.*different result/s.test(error.message));
  assert.deepEqual((await app('home')).saved, []);
});

test('one approved revision, separate tickets, immutable changes and independent restart', async t => {
  const root = temporary(t);
  const app = workspace(root);
  const { approve: token } = await app('preview', input(pitch));
  await assert.rejects(app('run', { token }), /expired/);
  const saved = await app('approve', { token });
  await assert.rejects(app('approve', { token }), /expired/);
  assert.equal(saved.virtual, undefined);
  assert.deepEqual(saved.attempts, []);
  const change = { source: saved.key, url: saved.url, brief: 'Open the pitch form\nProduct question\nCancel',
    clarifications: ['Removed “Dialog appears” because it repeats the result of step 1.'] };
  const next = await app('preview', change);
  assert.match(next.changes[0], /Media request.*Product question/);
  const revised = await app('approve', { token: next.approve });
  assert.equal(revised.revision, 2);
  assert.deepEqual(revised.clarifications, change.clarifications);
  await assert.rejects(approve(app, change), /newer revision/);
  const restored = workspace(root);
  assert.equal((await restored('home')).saved.length, 2);
  assert.deepEqual((await restored('open', saved)).steps, saved.steps);
  await assert.rejects(restored('run', { token: saved.run }), /expired/);
  const preview = await restored('export', revised);
  assert.equal(preview.reference, 2);
  for (const target of ['voiceover', 'nvda']) assert.ok(preview.inventory.includes('native-reference/' + target + '.spec.js'));
  assert.ok(!preview.inventory.some(path => path.endsWith('.tar.gz')));
  const { cwd, contents: archive } = await extract(t, restored, preview);
  await assert.rejects(restored('download', { token: preview.download }), /expired/);
  assert.ok(!archive.includes('Open the pitch form'));
  assert.ok(!archive.includes('Dialog appears'));
  assert.ok(!archive.includes(saved.run));
  assert.match(execFileSync(process.execPath, ['native-reference/revisions.js'], { cwd, encoding: 'utf8' }), /Product question/);
  const definition = JSON.parse(readFileSync(join(cwd, 'definition.json')));
  assert.deepEqual(definition.journey.parent, { id: definition.journey.id, revision: 1 });
  assert.equal(definition.journey.variables.topic.value, 'Product question');
});

test('a changed prepared runner preserves history and requires a freshly reviewed revision', async t => {
  const root = temporary(t);
  const first = await approve(workspace(root), { ...input(books), privateName: 'Weekend reading' });
  const file = join(root, readdirSync(root).find(f => f.endsWith('.json')));
  const original = JSON.parse(readFileSync(file));
  original.digest = '0'.repeat(64);
  const bytes = JSON.stringify(original);
  writeFileSync(file, bytes);
  const attempt = join(root, first.key, '000001-browser');
  mkdirSync(attempt);
  const result = { target: 'browser', outcome: 'completed', confirmed: 2, commands: 3, elapsedMs: 50 };
  writeFileSync(join(attempt, 'summary.json'), JSON.stringify(result));
  const restored = workspace(root);
  const saved = await restored('open', first);
  assert.equal(saved.needsReview, true);
  assert.equal(saved.run, undefined);
  assert.equal(saved.virtual, undefined);
  assert.deepEqual(saved.steps, first.steps);
  assert.deepEqual(saved.attempts, [result]);
  await assert.rejects(restored('export', first), /changed/);
  const review = await restored('preview', { ...input(books), source: first.key });
  assert.deepEqual(review.changes, ['The steps and stopping point are unchanged.']);
  const next = await restored('approve', { token: review.approve });
  assert.equal(next.revision, 2);
  assert.equal(next.privateName, first.privateName);
  assert.deepEqual(next.attempts, []);
  assert.ok(next.run);
  assert.deepEqual((await restored('open', first)).attempts, [result]);
  assert.match((await restored('export', next)).filename, /^book-search-revision-2-/);
  assert.equal(readFileSync(file, 'utf8'), bytes);
});

test('refuse stale script and observation changes before dispatch or export', async t => {
  const root = temporary(t);
  const app = workspace(root);
  const saved = await approve(app, input(books));
  const file = join(root, readdirSync(root).find(f => f.endsWith('.json')));
  const original = JSON.parse(readFileSync(file));
  for (const field of ['plan', 'observations']) {
    const data = structuredClone(original);
    const steps = field === 'plan' ? data.plan.steps : data.observations;
    steps[0].control.name = 'Substituted control';
    writeFileSync(file, JSON.stringify(data));
    const restored = workspace(root);
    const current = await restored('open', saved);
    await assert.rejects(restored('run', { token: current.run }));
    await assert.rejects(restored('export', saved));
    assert.equal((await restored('open', saved)).attempts.length, 0);
  }
});

test('bind a private local session, deny other origins, paths, media types and missing keys', async t => {
  const { server, url } = await serve(temporary(t));
  t.after(() => server.close());
  const { origin, hash } = new URL(url);
  const headers = { 'X-Workspace': hash.slice(1), Origin: origin, 'Content-Type': 'application/json' };
  const send = extra => fetch(origin + '/api/home', { method: 'POST', headers: { ...headers, ...extra }, body: '{}' });
  for (const extra of [{ 'X-Workspace': '' }, { Origin: 'https://elsewhere.example' }, { 'Content-Type': 'text/plain' }]) {
    assert.equal((await send(extra)).status, 403);
  }
  assert.equal((await send({})).status, 200);
  assert.equal((await fetch(origin + '/workspace.mjs')).status, 403);
  const shell = await fetch(origin);
  assert.match(shell.headers.get('content-security-policy'), /frame-ancestors 'none'/);
  assert.ok(!(await shell.text()).includes(hash.slice(1)));
});

test('one real run per decision, first interruption retained, receipt required, export tied to attempts', async t => {
  let visits = 0;
  const fixture = createServer((req, res) => {
    if (req.url === '/') visits++;
    res.setHeader('Content-Type', 'text/html');
    res.end(visits === 1 ? '<h1>Unavailable</h1>' :
      '<button type="button" onclick="document.querySelector(\'h1\').hidden=false">Explore</button><h1 hidden>Today</h1>');
  });
  await new Promise(resolve => fixture.listen(0, '127.0.0.1', resolve));
  t.after(() => fixture.close());
  const site = { name: 'Forecast', url: 'http://127.0.0.1:' + fixture.address().port + '/', forbid: ['Send mail'],
    example: ['Show today'], actions: [{ id: 'today', label: 'Show today', control: { role: 'button', name: 'Explore' },
      shows: { role: 'heading', name: 'Today' }, outcome: 'Today appears.' }] };
  const root = temporary(t);
  const app = workspace(root, { prepared: [site] });
  const saved = await approve(app, input(site));
  const stale = await app('open', saved);
  const old = await app('export', saved);
  assert.equal(visits, 0);
  const pending = app('run', { token: saved.run });
  await assert.rejects(app('run', { token: saved.run }), /expired/);
  await assert.rejects(app('download', { token: old.download }), /changed/);
  const first = await pending;
  assert.equal(first.attempts[0].outcome, 'indeterminate');
  await assert.rejects(app('run', { token: stale.run }), /expired/);
  const second = await app('run', { token: first.run });
  assert.equal(visits, 2);
  assert.deepEqual(second.attempts.map(a => a.confirmed), [0, 1]);
  assert.equal(second.attempts[1].outcome, 'completed');
  assert.equal(second.virtual, undefined);
  const preview = await app('export', saved);
  assert.ok(!preview.inventory.includes('reader.mjs'));
  assert.ok(!preview.inventory.some(path => path.endsWith('.used')));
  const { contents: archive } = await extract(t, app, preview);
  assert.ok(!archive.includes('Unavailable'));
  assert.ok(!archive.includes('domFocus":{"state"'));
});

test('prepared run and extracted ZIP each make one background read in an empty guest', async t => {
  const methods = [];
  const other = await site(t, () => 'Unexpected');
  const { url, requests } = await site(t, async (path, res, req) => {
    methods.push(req.method);
    if (path === '/background') {
      await new Promise(resolve => setTimeout(resolve, 400));
      res.writeHead(302, { location: other.url });
      return '';
    }
    return '<button type="button">Explore</button><script>' +
      'document.querySelector("button").onclick = () => {' +
      'if (document.cookie || localStorage.length) return;' +
      'document.cookie="guest=1"; localStorage.setItem("guest", "1");' +
      'fetch("/background").catch(() => { fetch("/late"); fetch("' + other.url + '"); });' +
      'document.body.appendChild(document.createElement("h1")).textContent = "Today";' +
      '}</script>';
  });
  const entry = { name: 'Forecast', url, forbid: ['Send mail'], example: ['Show today'],
    actions: [{ id: 'today', label: 'Show today', control: { role: 'button', name: 'Explore' },
      shows: { role: 'heading', name: 'Today' }, outcome: 'Today appears.' }] };
  const app = workspace(temporary(t), { prepared: [entry] });
  const saved = await approve(app, input(entry));
  const result = await app('run', { token: saved.run });
  assert.equal(result.attempts[0].outcome, 'completed');
  assert.deepEqual(requests, ['/', '/background']);
  assert.deepEqual(other.requests, []);
  const { cwd } = await extract(t, app, await app('export', saved));
  const replay = await replayExtraction(cwd);
  assert.equal(replay.unassisted.outcome, 'completed');
  assert.equal(replay.reviewKey, saved.key);
  assert.deepEqual(requests, ['/', '/background', '/', '/background']);
  assert.deepEqual(methods, ['GET', 'GET', 'GET', 'GET']);
  assert.deepEqual(other.requests, []);
});

test('prepared account signs in only for one allowed run and the export omits credentials', async t => {
  const requests = [];
  const fixture = createServer((req, res) => {
    requests.push(req.method + ' ' + req.url);
    if (req.url === '/session') {
      res.setHeader('Set-Cookie', 'sid=PRIVATE-CANARY; HttpOnly; Path=/');
      return res.end();
    }
    res.setHeader('Content-Type', 'text/html');
    res.end('<div role="status" aria-label="Current account">buyer</div>' +
      '<label>Search<input value=""></label>');
  });
  await new Promise(resolve => fixture.listen(0, '127.0.0.1', resolve));
  t.after(() => fixture.close());
  const origin = 'http://127.0.0.1:' + fixture.address().port;
  const site = { project: 'shop', environment: 'qa', account: 'buyer', name: 'Shop', url: origin + '/',
    exportLabel: '../PRIVATE-CANARY"\r\n',
    example: ['Enter blue mugs'], forbid: ['Place order'], actions: [{ id: 'query', label: 'Enter blue mugs',
      action: 'Enter', value: 'blue mugs', control: { role: 'textbox', name: 'Search' }, outcome: 'Search is filled.' }] };
  const project = { format: 1, id: 'shop', environments: { qa: { origin, login: { path: '/session', identity: 'Current account' },
    accounts: { buyer: { username: { external: 'BUYER_USER' }, password: { external: 'BUYER_PASSWORD' } } } } } };
  const bindings = join(temporary(t), 'test.json');
  writeFileSync(bindings, JSON.stringify({ origin, project: 'shop', environment: 'qa', account: 'buyer',
    values: { BUYER_USER: 'PRIVATE-CANARY-user', BUYER_PASSWORD: 'PRIVATE-CANARY-pass' } }), { mode: 0o600 });
  const app = workspace(temporary(t), { prepared: [site], project, bindings });
  const saved = await approve(app, input(site));
  assert.equal(saved.account, 'buyer');
  assert.deepEqual(requests, []);
  const outcome = await app('run', { token: saved.run });
  assert.equal(outcome.attempts[0].outcome, 'completed');
  assert.deepEqual(requests, ['POST /session', 'GET /']);
  const preview = await app('export', saved);
  assert.match(preview.filename, /^journey-revision-1-[a-f0-9]{10}\.zip$/);
  const { contents: bytes } = await extract(t, app, preview);
  assert.ok(bytes.includes('BUYER_USER'));
  assert.ok(!bytes.includes('PRIVATE-CANARY'));
  assert.ok(!bytes.includes(bindings));
  assert.equal(outcome.virtual, undefined);
});

test('decimal random output survives review and export without relaxing screening or dropping older IDs', async t => {
  const original = crypto.randomBytes;
  const bytes = '1234567890123456';
  const mock = t.mock.method(crypto, 'randomBytes', n => n === 8 ? Buffer.from(bytes, 'hex') : original(n));
  syncBuiltinESMExports();
  t.after(() => { mock.mock.restore(); syncBuiltinESMExports(); });
  const root = temporary(t);
  const app = workspace(root);
  const { draft } = propose(input(books));
  const legacy = 'j-abcdef0123456789';
  draft.definition.journey.id = legacy;
  const key = review(draft).key;
  writeFileSync(join(root, legacy + '-1.json'), JSON.stringify({ key, draft, reviewed: finalize(draft, false, key) }));
  const saved = await approve(app, input(books));
  const restored = workspace(root);
  const { saved: versions } = await restored('home', {});
  assert.deepEqual(new Set(versions.map(v => v.key)), new Set([key, saved.key]));
  const preview = await restored('export', saved);
  assert.ok(preview.inventory.includes('definition.json'));
  await assert.rejects(approve(app, { url: pitch.url, brief: '1234567890123456' }), /private/);
});
