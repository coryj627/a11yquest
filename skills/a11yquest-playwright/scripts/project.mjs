import assert from 'node:assert/strict';
import { lstatSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { fields, text } from '../../a11yquest-interview/scripts/route.mjs';
import { projectAlias as alias } from '../../a11yquest-interview/scripts/review.mjs';
import { screen } from '../../a11yquest-interview/scripts/share.mjs';

function reference(variable) {
  fields(variable, ['external']);
  assert(/^[A-Z][A-Z0-9_]{0,30}$/.test(text(variable.external)), 'Supply a named credential reference.');
  return variable.external;
}

// Validate the catalog, but project only the selected account into a script.
// No credential values, mutable project paths or other accounts are needed.
export function selectProject(draft, catalog) {
  if (catalog === undefined && !draft.project) return;
  assert(draft.project && catalog, 'Use the reviewed project and its private project directory together.');
  fields(catalog, ['format', 'id', 'environments', 'data']);
  screen(catalog);
  assert(catalog.format === 1 && catalog.id === draft.project, 'Use the reviewed project.');
  fields(catalog.environments);
  for (const [name, env] of Object.entries(catalog.environments)) {
    alias(name);
    fields(env, ['origin', 'login', 'accounts']);
    const url = URL.parse(text(env.origin));
    assert(url && url.origin === env.origin && (url.protocol === 'https:' ||
      (url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))),
      'Use an exact HTTPS or loopback origin.');
    if (!('accounts' in env || 'login' in env)) continue;
    fields(env.login, ['path', 'identity', 'identityRole']);
    if ('identityRole' in env.login) assert(['status', 'link', 'button', 'heading'].includes(env.login.identityRole),
      'Choose a named status, link, button or heading identifying the account.');
    text(env.login.identity);
    const path = text(env.login.path);
    const target = URL.parse(path, url);
    assert(target && target.origin === url.origin && target.pathname === path && path.startsWith('/') &&
      !path.startsWith('//') && !target.search && !target.hash, 'Use a same-origin sign-in path without parameters.');
    fields(env.accounts);
    const names = new Set();
    for (const [id, account] of Object.entries(env.accounts)) {
      alias(id);
      fields(account, ['username', 'password']);
      for (const ref of [reference(account.username), reference(account.password)]) {
        assert(!names.has(ref), 'Give each credential its own name within the environment.');
        names.add(ref);
      }
    }
  }
  const journey = draft.definition.journey;
  if ('data' in catalog) {
    fields(catalog.data);
    for (const [name, variable] of Object.entries(catalog.data)) {
      fields(variable, ['value']);
      if (typeof variable.value !== 'boolean' && !Number.isFinite(variable.value)) text(variable.value);
      if (Object.hasOwn(journey.variables, name)) {
        assert(isDeepStrictEqual(variable, journey.variables[name]), 'Review changes to shared test data first.');
      }
    }
  }
  assert(Object.hasOwn(catalog.environments, draft.environment), 'Unknown project environment.');
  const env = catalog.environments[draft.environment];
  assert(new URL(journey.start.url).origin === env.origin, 'The start is outside the reviewed environment.');
  if (!draft.account) return { project: catalog.id };
  assert(env.accounts && Object.hasOwn(env.accounts, draft.account), 'Unknown designated test account.');
  const account = env.accounts[draft.account];
  return { project: catalog.id, account: draft.account,
    login: { path: env.login.path, identity: { role: env.login.identityRole ?? 'status', name: env.login.identity },
      username: account.username.external, password: account.password.external } };
}

// The immutable review and its generated versions share a private revision
// directory. A repair must come from a sibling version's original runs folder.
export function versionDirectory(root, record, version, source) {
  const { id, revision } = record.draft.definition.journey;
  const name = 'version-' + alias(version);
  let dir = realpathSync(root);
  for (const segment of ['journeys', 'journey-' + alias(id), 'revision-' + revision]) {
    dir = join(dir, segment);
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    assert(lstatSync(dir).isDirectory(), 'Keep journey history inside the project.');
  }
  if (source) {
    const parent = dirname(realpathSync(source));
    assert(parent === join(dirname(parent), 'runs') && dirname(dirname(parent)) === dir,
      'Use the original run from this project revision.');
  }
  const file = join(dir, 'reviewed.json');
  try {
    writeFileSync(file, JSON.stringify(record, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    assert(lstatSync(file).isFile() && isDeepStrictEqual(JSON.parse(readFileSync(file)), record),
      'This project revision already has another review. Save a new revision.');
  }
  return join(dir, name);
}
