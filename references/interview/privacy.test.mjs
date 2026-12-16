import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { hash } from 'node:crypto';
import { existsSync, mkdtempDisposableSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { preview } from '../../skills/a11yquest-interview/scripts/review.mjs';
import { modelContext, screen } from '../../skills/a11yquest-interview/scripts/share.mjs';

const script = fileURLToPath(new URL('../../skills/a11yquest-interview/scripts/share.mjs', import.meta.url));
const context = { purpose: 'mapping', goal: 'Search the public catalog', observations: ['Search button under Catalog'] };

test('minimized model context accepts text only and screens provider and all model purposes', () => {
  for (const purpose of ['interview', 'mapping', 'reader', 'repair']) {
    const packet = { ...context, purpose };
    assert.deepEqual(modelContext(packet, 'Provider A'), { ...packet, provider: 'Provider A' });
    for (const key of ['image', 'cookies', 'reviewKey', 'permission', 'events', 'storageState', 'script']) {
      assert.throws(() => modelContext({ ...packet, [key]: 'private' }, 'Provider A'));
    }
    assert.throws(() => modelContext({ ...packet, tasks: [{}] }, 'Provider A'));
    assert.throws(() => modelContext(packet, 'author@example.org'));
  }
});

test('reject high-risk strings in drafts and transfer fields, including encoded URLs', () => {
  for (const line of [
    'person@example.org', 'Bearer abcdefg', 'Cookie: abc=123', 'password is private',
    'https://shop.example/?%2574oken=private', 'https://shop.example/#session_id=abc',
    'https://shop.example/#code=abc', 'https://user:secret@shop.example/',
    'https://shop.example/?q=user%40example.org', 'https://shop.example/?X-Amz-Signature=abc',
    '/Users/author/image.png', 'C:\\Users\\author', 'data:image/png;base64,abc', '<input value="x">',
    '4111 1111 1111 1111', 'b'.repeat(64),
  ]) {
    assert.throws(() => preview({ clues: [{ source: 'image', text: line }] }), /Withhold/);
    assert.throws(() => modelContext({ ...context, clarifications: [line] }, 'A'), /Withhold/);
  }
  assert.throws(() => screen({ variables: { password: { value: 'secret' } } }), /Withhold/);
  screen({ variables: { password: { external: 'TEST_PASSWORD' } } });
  screen('https://shop.example/?q=blue%20mugs');
});

function transfer(t) {
  const dir = mkdtempDisposableSync(join(tmpdir(), 'aq-share-'));
  t.after(() => dir.remove());
  const file = join(dir.path, 'input.json');
  const output = join(dir.path, 'copy.json');
  function call(input, ...args) {
    writeFileSync(file, JSON.stringify(input));
    return spawnSync(process.execPath, [script, file, ...args], { encoding: 'utf8' });
  }
  return { call, output };
}

test('release requires the exact preview and destination and never overwrites a file or prints rejected text', t => {
  const { call, output } = transfer(t);
  const args = ['--provider', 'Provider A'];
  const preview = call(context, ...args);
  assert.equal(preview.status, 0);
  const key = hash('sha256', preview.stdout);
  assert.ok(preview.stderr.includes(key));
  const release = ['--save', output, '--release', key];
  assert.equal(call(context, ...args, '--save', output).status, 1);
  assert.equal(call(context, '--provider', 'Provider B', ...release).status, 1);
  assert.equal(call({ ...context, goal: 'Different' }, ...args, ...release).status, 1);
  const denied = call({ ...context, goal: 'Cookie: PRIVATE-CANARY' }, ...args, ...release);
  assert.equal(denied.status, 1);
  assert.doesNotMatch(denied.stdout + denied.stderr, /PRIVATE-CANARY/);
  assert.ok(!existsSync(output));
  assert.equal(call(context, ...args, ...release).status, 0);
  assert.equal(call(context, ...args, ...release).status, 1);
  assert.equal(readFileSync(output, 'utf8'), preview.stdout);
  if (process.platform !== 'win32') assert.equal(statSync(output).mode & 0o777, 0o600);
});

test('result export excludes even nested private evidence, keys, paths, and unknown channel states', t => {
  const { call, output } = transfer(t);
  const secret = 'PRIVATE-CANARY';
  const run = { format: 1, target: 'playwright', reviewKey: secret, repairOf: { run: secret },
    unassisted: { outcome: 'indeterminate', confirmed: [secret], stoppedAt: secret, unreached: [secret, secret] },
    events: [{ browserState: { state: 'observed', value: { url: secret } }, domFocus: { state: secret },
      commands: { state: 'observed', value: [secret] }, readerOutput: { state: 'notApplicable' } }] };
  const preview = call(run, '--report');
  assert.equal(preview.status, 0);
  assert.equal(call(run, '--report', '--save', output, '--release', hash('sha256', preview.stdout)).status, 0);
  assert.deepEqual(JSON.parse(readFileSync(output)), {
    target: 'playwright', outcome: 'indeterminate', repair: true, confirmed: 1, unreached: 2,
    channels: { browserState: ['withheld'], domFocus: ['missing'], commands: ['withheld'],
      readerOutput: ['notApplicable'], readerPosition: ['missing'] },
  });
  assert.doesNotMatch(preview.stdout + preview.stderr, /PRIVATE-CANARY/);
});
