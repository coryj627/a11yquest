import { execFileSync } from 'node:child_process';
import { gzipSync } from 'node:zlib';

export function archive(cwd, members) {
  // Keep usernames, IDs, local times and extended attributes out of headers.
  // Explicit members also prevent stray files entering the archive during staging.
  const bsd = execFileSync('tar', ['--version'], { encoding: 'utf8' }).includes('bsdtar');
  const owner = bsd ? ['--uid', '0', '--gid', '0'] : ['--owner=0', '--group=0'];
  const tar = execFileSync('tar', [
    '-cf', '-', '--format=ustar', '--numeric-owner', ...owner, ...members,
  ], { cwd, env: { ...process.env, COPYFILE_DISABLE: '1', TAR_OPTIONS: '' } });
  return gzipSync(tar);
}
