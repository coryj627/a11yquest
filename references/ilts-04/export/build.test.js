import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  appendFileSync, copyFileSync, mkdirSync, mkdtempDisposableSync, readFileSync,
  readdirSync, statSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { gunzipSync } from 'node:zlib';
import { definitions } from '../revisions.js';

const reference = resolve(import.meta.dirname, '..');
const run = (cwd, ...args) => execFileSync(process.execPath, args, { cwd, encoding: 'utf8' });
const read = (cwd, file) => readFileSync(join(cwd, file), 'utf8');

function temporary(t) {
  const dir = mkdtempDisposableSync(join(tmpdir(), 'pitch-'));
  t.after(() => dir.remove());
  return dir.path;
}

for (const revision of ['1', '2']) {
  test('pitch@' + revision + ' has one self-contained definition and four targets', t => {
    const cwd = temporary(t);
    const name = 'ilts-04-pitch-' + revision;
    run(reference, 'export/build.js', revision, cwd);
    const archive = join(cwd, name + '.tar.gz');
    const tar = gunzipSync(readFileSync(archive));
    const list = execFileSync('tar', ['-tf', archive], { encoding: 'utf8' }).trim().split(/\r?\n/);
    assert.equal(list.length, new Set(list).size);
    assert.ok(list.every(member => member.startsWith(name + '/') && /^\w[\w.-]*$/.test(member.slice(name.length + 1))));
    // Inspect the actual ustar headers, including owner fields invisible after extraction.
    let offset = 0;
    for (const member of list) {
      const header = tar.subarray(offset, offset + 512);
      const field = (start, end) => header.toString('utf8', start, end).split('\0')[0].trim();
      assert.equal(field(0, 100), member);
      assert.equal(field(156, 157), '0'); // Regular files only, never links.
      for (const [start, end] of [[108, 116], [116, 124], [136, 148]]) {
        assert.equal(parseInt(field(start, end), 8), 0);
      }
      assert.ok(['', '0'].includes(field(265, 297)));
      assert.ok(['', '0'].includes(field(297, 329)));
      offset += 512 + Math.ceil(parseInt(field(124, 136), 8) / 512) * 512;
    }
    execFileSync('tar', ['-xzf', archive], { cwd });
    const root = join(cwd, name);
    const { files, placeholders, externalBindings, omitted } = JSON.parse(read(root, 'inventory.json'));
    assert.deepEqual([placeholders, externalBindings], [[], []]);
    assert.deepEqual(omitted, ['credentials', 'sessions', 'raw evidence', 'authoring history', 'other revisions']);
    assert.deepEqual(readdirSync(root).sort(), [...Object.keys(files), 'inventory.json', 'revisions.js'].sort());
    for (const [path, digest] of Object.entries(files)) {
      assert.ok(statSync(join(root, path)).isFile());
      assert.equal(createHash('sha256').update(read(root, path)).digest('hex'), digest);
    }
    const definition = JSON.parse(read(root, 'pitch.json'));
    assert.deepEqual(definition, definitions[Number(revision) - 1]);
    const { journey, sequences } = definition;
    assert.equal(sequences.length, 1);
    assert.deepEqual(journey.steps[0].use, { id: 'prepare-pitch', revision: 1 });
    assert.deepEqual(sequences[0].steps.map(step => step.id), ['open', 'choose']);
    assert.deepEqual(journey.stop, { after: 'cancel', forbid: ['Submit a pitch'] });
    const topic = revision === '1' ? 'Media request' : 'Product question';
    for (const file of ['brief.md', 'manual.md', 'README.md', 'validation.md']) {
      const text = read(root, file);
      assert.ok(text.includes(topic));
      assert.doesNotMatch(text, /{{\w+}}/);
      for (const [, href] of text.matchAll(/\]\((?!https:\/\/)([^)]+)\)/g)) {
        assert.ok(Object.hasOwn(files, href) || href === 'inventory.json', href);
      }
    }
    const scripts = JSON.parse(read(root, 'package.json')).scripts;
    assert.equal(scripts.test, 'playwright test --project=browser-' + revision);
    assert.equal(scripts.virtual, 'playwright test --project=virtual-' + revision);
    for (const target of ['story-pitch', 'virtual', 'nvda', 'voiceover']) assert.ok(files[target + '.spec.js']);
    assert.ok(run(root, 'revisions.js').includes(topic));
    const assisted = spawnSync(process.execPath, ['revisions.js'], {
      cwd: root, env: { ...process.env, ILTS04_ASSIST: '1' }, encoding: 'utf8',
    });
    assert.match(assisted.stderr, /Clear ILTS04_ASSIST/);
    for (const change of [
      d => d.sequences.pop(), d => d.journey.steps[0].use.revision++,
      d => d.journey.steps.push({ id: 'submit' }), d => delete d.journey.variables.topic,
    ]) {
      const edited = structuredClone(definition);
      change(edited);
      writeFileSync(join(root, 'pitch.json'), JSON.stringify(edited, null, 2) + '\n');
      assert.match(spawnSync(process.execPath, ['revisions.js'], { cwd: root, encoding: 'utf8' }).stderr, /pitch.json changed/);
    }
    // Replacing the inventory to hide edits must fail before trusting its list.
    writeFileSync(join(root, 'inventory.json'), '{"files":{}}');
    assert.match(spawnSync(process.execPath, ['revisions.js'], { cwd: root, encoding: 'utf8' }).stderr, /inventory.json changed/);
  });
}

test('exclude stray private data and refuse unreviewed changes in allowed files', t => {
  const root = temporary(t);
  const cwd = join(root, 'references', 'ilts-04');
  mkdirSync(join(cwd, 'export'), { recursive: true });
  copyFileSync(join(reference, '../../LICENSE'), join(root, 'LICENSE'));
  for (const dir of ['', 'export']) {
    for (const name of readdirSync(join(reference, dir)).filter(n => /\.(js|json|md)$/.test(n))) {
      copyFileSync(join(reference, dir, name), join(cwd, dir, name));
    }
  }
  mkdirSync(join(cwd, 'results'));
  for (const name of ['.env', '.npmrc', 'storageState.json', 'results/trace.zip', 'private.md']) {
    writeFileSync(join(cwd, name), 'PRIVATE-CANARY');
  }
  run(cwd, 'export/build.js', '1');
  const archive = join(cwd, 'exports/ilts-04-pitch-1.tar.gz');
  assert.ok(!gunzipSync(readFileSync(archive)).includes('PRIVATE-CANARY'));
  const reject = (...args) => spawnSync(process.execPath, ['export/build.js', ...args], { cwd, encoding: 'utf8' });
  assert.match(reject('1').stderr, /EEXIST/);
  assert.match(reject('3').stderr, /Usage/);
  appendFileSync(join(cwd, 'story-pitch.spec.js'), '// PRIVATE-CANARY');
  const changed = reject('2');
  assert.match(changed.stderr, /Unreviewed content/);
  assert.doesNotMatch(changed.stderr, /PRIVATE-CANARY/);
  assert.deepEqual(readdirSync(join(cwd, 'exports')), ['ilts-04-pitch-1.tar.gz']);
});
