import assert from 'node:assert/strict';
import { mkdtempDisposableSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { listen } from '../../web/server.mjs';
import { study } from './session.mjs';

function fresh(t) {
  const dir = mkdtempDisposableSync(join(tmpdir(), 'study-'));
  t.after(() => dir.remove());
  return join(dir.path, 'session');
}
const pitch = { url: 'https://ilovethunderstorms.com/', brief: 'Pitch a storm story\nMedia request\nCancel' };
const change = { ...pitch, brief: 'Pitch a storm story\nProduct question\nCancel' };
const travel = { url: 'https://books.toscrape.com/', brief: 'Travel' };
const book = { ...travel, brief: 'Travel\nA Year in Provence ...' };

const save = async (call, data) => call('approve', { token: (await call('preview', data)).approve });
const events = path => readFileSync(join(path, 'observations.jsonl'), 'utf8').trim().split('\n').map(line => JSON.parse(line));

test('disabled by default, no reused workspaces or browser execution even with a valid ticket', async t => {
  const path = fresh(t);
  const call = study(path, 'pitch');
  const saved = await save(call, pitch);
  await assert.rejects(call('run', { token: saved.run }), /No visit/);
  assert.deepEqual((await call('open', saved)).attempts, []);
  assert.deepEqual(readdirSync(path), ['workspace']);
  assert.throws(() => study(path, 'books', true), { code: 'EEXIST' });
});

for (const [task, first, edit] of [['pitch', pitch, change], ['books', travel, book]]) {
  test(task + ' links the approved edit to the released archive and writes only fixed measurements', async t => {
    const path = fresh(t);
    const { server, url } = await listen(study(path, task, true));
    t.after(() => server.close());
    const { hash, origin } = new URL(url);
    async function call(action, body) {
      const response = await fetch(origin + '/api/' + action, { method: 'POST', body: JSON.stringify(body),
        headers: { origin, 'X-Workspace': hash.slice(1), 'Content-Type': 'application/json' } });
      if (!response.ok) throw new Error('refused');
      return action === 'download' ? response.arrayBuffer() : response.json();
    }
    await call('home', {});
    await call('preview', { ...first, brief: 'PRIVATE-CANARY' });
    const original = await save(call, first);
    await assert.rejects(call('run', { token: original.run }), /refused/);
    const revised = await save(call, { ...edit, source: original.key });
    const preview = await call('export', revised);
    const bytes = await call('download', { token: preview.download });
    assert.ok(bytes.byteLength > 0);
    await assert.rejects(call('download', { token: preview.download }), /refused/);
    const rows = events(path);
    assert.deepEqual(rows.map(r => r.event), ['ready', 'clarification', 'review', 'original', 'runPrevented',
      'review', 'revision', 'revisionPreview', 'revisionReleased', 'rejected']);
    assert.equal(rows[0].elapsedMs, 0);
    for (const row of rows) {
      assert.deepEqual(Object.keys(row), ['event', 'elapsedMs', 'hostMs']);
      for (const n of [row.elapsedMs, row.hostMs]) assert.ok(Number.isSafeInteger(n) && n >= 0);
    }
  });
}

test('wrong value, separate creation, wrong parent and older download never confirm the requested edit', async t => {
  const path = fresh(t);
  const call = study(path, 'pitch', true);
  await call('home', {});
  const first = await save(call, pitch);
  await save(call, { ...change, source: first.key, brief: 'Open the pitch form\nSponsorship\nCancel' });
  await save(call, change);
  const other = await save(call, travel);
  await save(call, { ...change, source: other.key });
  const correct = await save(call, pitch);
  const revised = await save(call, { ...change, source: correct.key });
  const old = await call('export', first);
  await call('export', revised);
  await call('download', { token: old.download });
  const milestones = events(path).map(r => r.event);
  assert.equal(milestones.filter(e => e === 'revision').length, 1);
  assert.deepEqual(milestones.slice(-3), ['otherPreview', 'revisionPreview', 'otherRelease']);
  assert.ok(!milestones.includes('revisionReleased'));
});

test('a lost observation file does not turn a successful save into a failed approval', async t => {
  const { mkdirSync, renameSync } = await import('node:fs');
  const path = fresh(t);
  const call = study(path, 'books', true);
  await call('home', {});
  const { approve } = await call('preview', travel);
  const file = join(path, 'observations.jsonl');
  renameSync(file, file + '.original');
  mkdirSync(file);
  const warn = t.mock.method(console, 'error', () => {});
  assert.equal((await call('approve', { token: approve })).revision, 1);
  assert.equal((await call('home', {})).saved.length, 1);
  assert.equal(warn.mock.callCount(), 1);
  assert.match(warn.mock.calls[0].arguments[0], /Observation stopped/);
});
