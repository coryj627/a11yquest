import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

export function archive(cwd, members, format = 'tar.gz') {
  // Keep usernames, IDs, local times and extended attributes out of headers.
  // Explicit members also prevent stray files entering the archive during staging.
  const bsd = execFileSync('tar', ['--version'], { encoding: 'utf8' }).includes('bsdtar');
  const env = { ...process.env, COPYFILE_DISABLE: '1', TAR_OPTIONS: '', TZ: 'UTC' };
  if (format === 'zip' && !bsd) {
    // GNU tar cannot write ZIP. Info-ZIP's -X omits extra owner and time fields.
    return execFileSync('zip', ['-X', '-q', '-', ...members], { cwd, env: { ...env, ZIP: '', ZIPOPT: '' } });
  }
  const owner = bsd ? ['--uid', '0', '--gid', '0'] : ['--owner=0', '--group=0'];
  const tar = execFileSync('tar', [
    '-cf', '-', '--format=ustar', '--numeric-owner', ...owner, ...members,
  ], { cwd, env });
  if (format === 'zip') {
    // Writing a ZIP directly from disk also records the staging files' change
    // times. Convert only the normalized members, without that metadata.
    // A file in the fresh staging directory also avoids tar's stdout padding.
    const path = join(cwd, 'journey.zip');
    execFileSync('tar', ['-cf', path, '--format=zip', '@-'], { input: tar, env });
    return readFileSync(path);
  }
  return gzipSync(tar);
}
