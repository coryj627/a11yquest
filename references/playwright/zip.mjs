import assert from 'node:assert/strict';
import { execFileSync, execFile } from 'node:child_process';
import crypto from 'node:crypto';
import { cpSync, mkdtempDisposableSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { promisify } from 'node:util';

export function temporary(t) {
  const folder = mkdtempDisposableSync(join(tmpdir(), 'quest-'));
  t.after(() => folder.remove());
  return folder.path;
}

export async function extract(t, app, preview) {
  const { filename, bytes } = await app('download', { token: preview.download });
  assert.equal(filename, preview.filename);
  assert.equal(crypto.hash('sha256', bytes), preview.sha256);
  assert.equal(bytes.readUInt32LE(), 0x04034b50);
  // No archive comment or trailing tar block padding.
  assert.equal(bytes.readUInt32LE(bytes.length - 22), 0x06054b50);
  const root = temporary(t);
  const file = join(root, filename);
  writeFileSync(file, bytes);
  const cwd = temporary(t);
  if (process.platform === 'win32') execFileSync('tar', ['-xf', file], { cwd });
  else execFileSync('unzip', ['-q', file], { cwd });
  const paths = readdirSync(cwd, { recursive: true, withFileTypes: true })
    .filter(item => item.isFile()).map(item => relative(cwd, join(item.parentPath, item.name)).replaceAll('\\', '/'));
  assert.deepEqual(paths.sort(), preview.inventory);
  return { cwd, contents: Buffer.concat(paths.map(path => readFileSync(join(cwd, path)))) };
}

// An isolated directory, with no development checkout, project credentials,
// provider settings or earlier permission in the child process environment.
export async function replayExtraction(cwd, { simulateCart = false } = {}) {
  const { PATH, HOME, USERPROFILE, TMPDIR, TEMP, SystemRoot, PLAYWRIGHT_BROWSERS_PATH } = process.env;
  const options = { cwd, env: { PATH, HOME, USERPROFILE, TMPDIR, TEMP, SystemRoot, PLAYWRIGHT_BROWSERS_PATH } };
  const exec = promisify(execFile);
  if (process.env.A11YQUEST_VERIFY_INSTALL === '1') {
    await exec('npm', ['ci', '--ignore-scripts', '--offline', '--no-audit', '--no-fund'], options);
  } else {
    // Routine offline tests use copies of the three already installed packages.
    for (const name of ['@playwright/test', 'playwright', 'playwright-core']) {
      cpSync(new URL('../ilts-04/node_modules/' + name, import.meta.url), join(cwd, 'node_modules', name), { recursive: true });
    }
  }
  await assert.rejects(exec(process.execPath, ['replay.mjs', 'browser'], options), /authorize one visit/);
  assert.ok(!readdirSync(cwd).includes('runs'));
  const command = ['replay.mjs', '--allow-once', 'browser'];
  if (simulateCart) {
    await assert.rejects(exec(process.execPath, command, options), /isolated cart simulation/);
    assert.ok(!readdirSync(cwd).includes('runs'));
    command.push('--simulate-cart');
  }
  await exec(process.execPath, command, options);
  return replayResult(cwd);
}

// A refused replay also writes a result before exiting. Read it while the
// isolated extraction still exists, without granting a second visit.
export function replayResult(cwd) {
  const runs = join(cwd, 'runs');
  const results = readdirSync(runs).filter(name => name.endsWith('.json'));
  assert.equal(results.length, 1);
  const bytes = readFileSync(join(runs, results[0]));
  assert(crypto.hash('sha256', bytes) + '.json' === results[0], 'Replay result digest mismatch.');
  return JSON.parse(bytes);
}
