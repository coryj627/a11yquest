// Host-only setup for the trusted local Next build. Never part of a ZIP.
import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { once } from 'node:events';
import { cpSync, existsSync, symlinkSync } from 'node:fs';
import { join, dirname, basename } from 'node:path';
import { temporary } from '../playwright/zip.mjs';
import { digest } from './deployed-assets.mjs';

export function copyBuild(t, build) {
  assert.equal(basename(build), '.next');
  const cwd = temporary(t);
  for (const entry of ['package.json', 'public/assets', '.next']) {
    if (entry === 'public/assets' && !existsSync(join(dirname(build), entry))) continue;
    cpSync(join(dirname(build), entry), join(cwd, entry), {
      recursive: true, filter: file => file !== join(build, 'cache'),
    });
  }
  symlinkSync(join(dirname(build), 'node_modules'), join(cwd, 'node_modules'), 'dir');
  return cwd;
}

export async function withSite(t, build, visit) {
  const cwd = copyBuild(t, build);
  const child = fork(new URL('./comparison-site.mjs', import.meta.url), [], {
    cwd, execArgv: [], env: { PATH: process.env.PATH, HOME: cwd, NEXT_TELEMETRY_DISABLED: '1', NODE_ENV: 'production' },
  });
  try {
    const [origin] = await once(child, 'message', { signal: AbortSignal.timeout(15000) });
    assert(/^http:\/\/127\.0\.0\.1:\d+$/.test(origin));
    return await visit(origin, child);
  } finally {
    // The callback owns this instance for exactly one visit.
    if (child.exitCode === null && !child.signalCode) {
      const exit = once(child, 'exit', { signal: AbortSignal.timeout(5000) });
      if (child.connected) child.disconnect();
      await exit;
    }
    assert.equal(child.exitCode, 0);
  }
}

export function responseHeaders(all) {
  const headers = {};
  for (const name of ['content-type', 'x-nextjs-prerender', 'x-nextjs-postponed', 'content-security-policy',
    'content-disposition', 'x-content-type-options', 'vary', 'cache-control']) {
    if (all[name]) headers[name] = all[name];
  }
  // Chromium exposes the duplicated prerender field as a comma list.
  if (headers['x-nextjs-prerender'] === '1\n1') headers['x-nextjs-prerender'] = '1, 1';
  return headers;
}

export function externalHint(document) {
  const hints = [...document.toString().matchAll(/<link [^>]*href="(https:\/\/[^"]+)"/g)];
  assert.equal(hints.length, 1);
  return digest(hints[0][1]);
}
