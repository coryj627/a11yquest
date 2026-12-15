import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  chmodSync, lstatSync, mkdirSync, mkdtempDisposableSync, readFileSync, utimesSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { gzipSync } from 'node:zlib';
import { join, resolve } from 'node:path';
import { definitions } from '../revisions.js';

const [revision, destination = 'exports', ...extra] = process.argv.slice(2);
if (!['1', '2'].includes(revision) || extra.length) {
  throw new Error('Usage: npm run export -- <1 or 2> [output directory]');
}

function source(path) {
  const url = new URL('../' + path, import.meta.url);
  if (!lstatSync(url).isFile()) throw new Error('Expected a regular source file for ' + path);
  return readFileSync(url, 'utf8').replaceAll('\r\n', '\n');
}

const json = value => JSON.stringify(value, null, 2) + '\n';
const hash = text => createHash('sha256').update(text).digest('hex');
const definition = definitions[Number(revision) - 1];
const topic = definition.journey.variables.topic.value;
const pkg = JSON.parse(source('package.json'));
pkg.scripts = {
  verify: 'node revisions.js',
  test: `playwright test --project=browser-${revision}`,
  replay: `playwright test --project=browser-${revision} --repeat-each=3`,
  virtual: `playwright test --project=virtual-${revision}`,
  voiceover: pkg.scripts.voiceover,
  nvda: pkg.scripts.nvda,
  compare: pkg.scripts.compare,
};

// Never traverse the working tree or an evidence directory. Keep this list
// independent of .gitignore, which is not an export policy.
const files = {
  'README.md': source('export/README.md').replaceAll('{{topic}}', topic).replaceAll('{{revision}}', revision),
  LICENSE: source('../../LICENSE'),
  'pitch.json': json(definition),
  'brief.md': revision === '1' ? source('brief.md') :
    source('brief-v2.md').replace('[`pitch@1`](brief.md)', '`pitch@1`'),
  'manual.md': source('manual.md').replaceAll('Media request', topic),
  'validation.md': source('export/validation-' + revision + '.md'),
  'package.json': json(pkg),
};
for (const file of [
  'package-lock.json', 'playwright.config.js', 'story-pitch.spec.js', 'evidence.js',
  'compare.js', 'comparison.js', 'virtual.spec.js', 'virtual-reader.js', 'virtual-route.js',
  'voiceover.spec.js', 'voiceover-reader.js', 'voiceover-route.js', 'playwright.voiceover.config.js',
  'nvda.spec.js', 'nvda-reader.js', 'nvda-route.js', 'playwright.nvda.config.js',
]) files[file] = source(file);

files['inventory.json'] = json({
  format: 1, journey: 'pitch@' + revision, sequence: 'prepare-pitch@1',
  omitted: ['credentials', 'sessions', 'raw evidence', 'authoring history', 'other revisions'],
  externalBindings: [], placeholders: [],
  files: Object.fromEntries(Object.entries(files).map(([name, text]) => [name, hash(text)])),
});
files['revisions.js'] = source('export/revisions.js')
  .replace('INVENTORY_SHA256', hash(files['inventory.json']));

// An extra secret in an allowed file is just as private as an unlisted file.
// Pin the verifier, which in turn pins the inventory and every payload byte.
const fingerprint = hash(files['revisions.js']);
const reviewed = JSON.parse(source('export/reviewed.json'));
if (fingerprint !== reviewed[revision]) {
  throw new Error(`Unreviewed content for pitch@${revision}. Review all inputs before updating export/reviewed.json. Candidate SHA-256 ${fingerprint}`);
}

const name = 'ilts-04-pitch-' + revision;
const staging = mkdtempDisposableSync(join(tmpdir(), 'ilts-export-'));
try {
  const root = join(staging.path, name);
  mkdirSync(root);
  for (const [file, contents] of Object.entries(files)) {
    const path = join(root, file);
    writeFileSync(path, contents);
    chmodSync(path, 0o644);
    utimesSync(path, 0, 0);
  }
  // Keep usernames, IDs, local times and extended attributes out of headers.
  // Explicit members also prevent stray files entering the archive during staging.
  const bsd = execFileSync('tar', ['--version'], { encoding: 'utf8' }).includes('bsdtar');
  const owner = bsd ? ['--uid', '0', '--gid', '0'] : ['--owner=0', '--group=0'];
  const members = Object.keys(files).sort().map(file => name + '/' + file);
  const tar = execFileSync('tar', [
    '-cf', '-', '--format=ustar', '--numeric-owner', ...owner, ...members,
  ], { cwd: staging.path, env: { ...process.env, COPYFILE_DISABLE: '1', TAR_OPTIONS: '' } });
  mkdirSync(destination, { recursive: true });
  const output = resolve(destination, name + '.tar.gz');
  writeFileSync(output, gzipSync(tar), { flag: 'wx' });
  console.log('Created', output);
} finally {
  staging.remove();
}
