import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import { syncBuiltinESMExports } from 'node:module';
import { mkdtempDisposableSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { gunzipSync } from 'node:zlib';
import { finalize, preview as review } from '../skills/a11yquest-interview/scripts/review.mjs';
import { propose } from './author.mjs';
import { serve } from './server.mjs';
import { sites } from './sites.mjs';
import { workspace } from './workspace.mjs';

function temporary(t) {
  const folder = mkdtempDisposableSync(join(tmpdir(), 'quest-'));
  t.after(() => folder.remove());
  return folder.path;
}

const [pitch, books] = sites;
const input = site => ({ url: site.url, brief: site.example.join('\n') });
const approve = async (app, request) => app('approve', { token: (await app('preview', request)).approve });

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

test('one approved revision, separate tickets, immutable changes and independent restart', async t => {
  const root = temporary(t);
  const app = workspace(root);
  const { approve: token } = await app('preview', input(pitch));
  await assert.rejects(app('run', { token }), /expired/);
  const saved = await app('approve', { token });
  await assert.rejects(app('approve', { token }), /expired/);
  assert.equal(saved.virtual, undefined);
  assert.deepEqual(saved.attempts, []);
  const change = { source: saved.key, url: saved.url, brief: 'Open the pitch form\nProduct question\nCancel' };
  const next = await app('preview', change);
  assert.match(next.changes[0], /Media request.*Product question/);
  const revised = await app('approve', { token: next.approve });
  assert.equal(revised.revision, 2);
  await assert.rejects(approve(app, change), /newer revision/);
  const restored = workspace(root);
  assert.equal((await restored('home')).saved.length, 2);
  assert.deepEqual((await restored('open', saved)).steps, saved.steps);
  await assert.rejects(restored('run', { token: saved.run }), /expired/);
  const preview = await restored('export', revised);
  assert.equal(preview.reference, 2);
  assert.ok(preview.inventory.includes('native-reference.tar.gz'));
  const bytes = await restored('download', { token: preview.download });
  await assert.rejects(restored('download', { token: preview.download }), /expired/);
  const archive = gunzipSync(bytes);
  assert.ok(!archive.includes('Open the pitch form'));
  assert.ok(!archive.includes(saved.run));
  const path = join(root, 'export.tar.gz');
  writeFileSync(path, bytes);
  const definition = JSON.parse(execFileSync('tar', ['-xOf', path, 'definition.json']));
  assert.deepEqual(definition.journey.parent, { id: definition.journey.id, revision: 1 });
  assert.equal(definition.journey.variables.topic.value, 'Product question');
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
  const archive = gunzipSync(await app('download', { token: preview.download }));
  assert.ok(!archive.includes('Unavailable'));
  assert.ok(!archive.includes('.used\0'));
  assert.ok(!archive.includes('domFocus":{"state"'));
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
  const bytes = gunzipSync(await app('download', { token: preview.download }));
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
