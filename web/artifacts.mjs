import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { hash } from 'node:crypto';
import { mkdirSync, mkdtempDisposableSync, readFileSync, readdirSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual, promisify } from 'node:util';
import { archive } from '../references/ilts-04/export/archive.js';
import { reportSummary } from '../skills/a11yquest-interview/scripts/share.mjs';
import { articleTemplate, restriction } from '../skills/a11yquest-playwright/scripts/restricted-article.mjs';
import { render } from '../skills/a11yquest-playwright/scripts/generate.mjs';
import { Problem } from './author.mjs';
import { actionText } from './guided.js';

const exec = promisify(execFile);
const pilot = new URL('../references/ilts-04/', import.meta.url);
const source = path => readFileSync(new URL(path, import.meta.url));
const json = value => JSON.stringify(value, null, 2) + '\n';
const digest = value => hash('sha256', value);
export const write = (path, bytes) => writeFileSync(path, bytes, { flag: 'wx', mode: 0o600 });

const cart = plan => plan.discovered === 1 && plan.steps.at(-1)?.check === 'cart';

// Only these files can travel. Never walk a project, run or evidence folder.
export function payload({ plan, reader, reviewed }) {
  const pkg = JSON.parse(readFileSync(new URL('package.json', pilot)));
  delete pkg.scripts;
  let launcher = articleTemplate(source('replay.mjs').toString(), plan)
    .replace(/^\/\* simulation \*\/([^\n]*\n)/m, cart(plan) ? '$1' : '');
  if (plan.articlePolicy === 1) {
    launcher = launcher.replace('/* RESTRICTION */', () => JSON.stringify(restriction))
      .replace("result.unassisted.outcome === 'completed'", "result.unassisted.outcome === 'limited'");
  }
  const files = {
    'package.json': json(pkg),
    'journey.spec.mjs': render(plan),
    'definition.json': json(reviewed.draft.definition),
    'replay.mjs': launcher,
  };
  if (plan.articlePolicy === 1) files['coverage.json'] = json({ reviewKey: plan.reviewKey, coverage: plan.coverage });
  if (reader) {
    files['reader.mjs'] = source('reader.mjs');
    files['network.mjs'] = source('../skills/a11yquest-playwright/scripts/network.mjs');
    for (const name of ['virtual-route.js', 'virtual-reader.js']) files[name] = readFileSync(new URL(name, pilot));
  }
  files['replay.json'] = json({ plan, reader, files: Object.fromEntries(
    Object.entries(files).map(([name, content]) => [name, digest(content)])) });
  return files;
}

export async function run(revision, target, dir, bindings, simulateCart) {
  const flags = [];
  if (cart(revision.plan)) {
    assert(simulateCart === true && target === 'browser' && revision.plan.environment === 'Local');
    flags.push('--simulate-cart');
  }
  const files = payload(revision);
  // The process only sees newly materialized, reviewed files and pinned dependencies.
  for (const [name, data] of Object.entries(files)) write(join(dir, name), data);
  symlinkSync(fileURLToPath(new URL('node_modules', pilot)), join(dir, 'node_modules'), 'junction');
  const { PATH, HOME, USERPROFILE, TMPDIR, TEMP, SystemRoot, PLAYWRIGHT_BROWSERS_PATH } = process.env;
  let exit = 0;
  try {
    await exec(process.execPath, ['replay.mjs', '--allow-once', target, ...flags], {
      cwd: dir, timeout: 75000, env: { PATH, HOME, USERPROFILE, TMPDIR, TEMP, SystemRoot,
        PLAYWRIGHT_BROWSERS_PATH, A11YQUEST_BINDINGS: revision.plan.account ? bindings : undefined },
    });
  } catch (error) { exit = error.code; }

  const folder = join(dir, 'runs');
  const names = readdirSync(folder);
  const results = names.filter(name => name.endsWith('.json'));
  assert.equal(results.length, 1);
  const data = readFileSync(join(folder, results[0]));
  const result = JSON.parse(data);
  if (target === 'reader') {
    assert.equal(exit, 0);
    const { outcome, confirmed, commands, elapsedMs, reason } = result;
    return { target, outcome, confirmed, commands, elapsedMs, reason };
  }
  const receipt = JSON.parse(readFileSync(join(folder, names.find(name => name.endsWith('.receipt')))));
  assert.equal(receipt.result, digest(data) + '.json');
  assert.equal(receipt.exit, exit);
  assert.equal(result.reviewKey, revision.reviewed.review.key);
  return { ...reportSummary(result), target, elapsedMs: result.elapsedMs, commands: result.commandCount,
    ...(result.boundary === 'scriptChanged' && result.scriptRule && { scriptRule: result.scriptRule }),
    ...(result.coverage && { coverage: result.coverage }),
    reason: result.unassisted.reason };
}

// A saved summary is private input. Bound counts and reconstruct channel
// states from the fixed vocabulary before allowing them into a guest ZIP.
function guestProgress(attempt, length, coverage) {
  const { target, outcome, confirmed, unreached, channels } = attempt;
  const success = coverage ? 'limited' : 'completed';
  if (target !== 'browser' || ![success, 'indeterminate'].includes(outcome) ||
      ![confirmed, unreached].every(n => Number.isSafeInteger(n) && n >= 0) || confirmed + unreached > length ||
      (outcome === success ? confirmed !== length : confirmed === length)) {
    return { target: 'browser', outcome: 'unknown' };
  }
  const safe = {};
  for (const name of ['browserState', 'domFocus', 'commands', 'readerOutput', 'readerPosition']) {
    const states = channels?.[name];
    safe[name] = Array.isArray(states) && states.length && states.every(s =>
      ['withheld', 'missing', 'notApplicable'].includes(s)) ? [...new Set(states)] : ['missing'];
  }
  if ((outcome === 'limited' || attempt.coverage !== undefined) && !isDeepStrictEqual(attempt.coverage, coverage)) {
    return { target: 'browser', outcome: 'unknown' };
  }
  return { target, outcome, confirmed, unreached, channels: safe, ...(attempt.coverage && { coverage }) };
}

export async function bundle(revision, attempts, exportLabel) {
  const { reader, plan } = revision;
  // Only an explicitly public label can enter the filename. The short code
  // distinguishes separate journeys on one site and stays stable across edits.
  const label = typeof exportLabel === 'string' && exportLabel.length <= 40 && /^[a-z]+(?:-[a-z]+)*$/.test(exportLabel)
    ? exportLabel : 'journey';
  const filename = (plan.coverage ? 'limited-' : '') + label + '-revision-' + plan.journey.revision + '-' + digest(plan.journey.id).slice(0, 10) + '.zip';
  const files = payload(revision);
  files['package-lock.json'] = readFileSync(new URL('package-lock.json', pilot));
  files.LICENSE = source('../LICENSE');
  files['progress.json'] = json(plan.discovered ? attempts.map(a => guestProgress(a, plan.steps.length, plan.coverage)) :
    attempts.map(({ target, outcome, confirmed, unreached, channels }) => ({ target, outcome, confirmed, unreached, channels })));
  const manual = plan.steps.map((s, i) => (i + 1) + '. ' +
    (plan.discovered ? actionText(s) + '.' : s.instruction) + ' ' + s.outcome).join('\n');
  const staging = mkdtempDisposableSync(join(tmpdir(), 'a11yquest-'));
  try {
    // The separately verified native handoff has fixed sequence pins and
    // evidence of its own. Never present its runs as runs of this revision.
    const reference = reader === 'pitch' ? ['Media request', 'Product question'].indexOf(plan.steps[1].value) + 1 : 0;
    if (reference) {
      const { referenceFiles } = await import('../references/ilts-04/export/build.js');
      mkdirSync(join(staging.path, 'native-reference'));
      for (const [name, contents] of Object.entries(referenceFiles(String(reference)))) {
        files['native-reference/' + name] = contents;
      }
    }
    files['README.txt'] = [
      plan.articlePolicy === 1 && 'Limited coverage. ' + restriction.notice,
      plan.articlePolicy === 1 && 'See coverage.json. Replay checks each link, click, address and main heading again.',
      'Review the source and authorize the visit before replay. Use a fresh folder for each person.',
      'Start at ' + plan.start + ' in ' + plan.environment + '. ' + plan.conditions.join('. '),
      plan.guestPolicy === 2 && 'The first page must open at ' + plan.landing +
        (plan.menuData?.publicLinks
          ? '. Allow the reviewed guest actions, same-site scripts and styles, and one changing menu. Only reviewed public links can appear in the file. Verify the same section, link and destination on each run.'
          : plan.menuData ? '. Allow the reviewed guest actions, same-site scripts and styles, and one menu file. A missing or changed menu file stops the run.'
          : '. Allow only the reviewed guest actions and same-site scripts and styles. Unexpected actions stop the run.'),
      plan.storagePolicy && 'The site can use temporary storage across pages. Each run starts empty and discards this storage when it ends. No browser storage is included in this ZIP.',
      plan.evaluationDigests?.length === 2
        ? 'The browser blocked text from running as code in two places during setup. Replay must verify both blocks in order, the header link, its destination and every remaining action.'
        : (plan.evaluationDigest || plan.evaluationDigests) && 'The browser blocked one attempt to run text as code during setup. Replay must block the same attempt, verify the header link and its destination, and check every remaining action.',
      plan.directImports
        ? 'Replay verifies each direct import against the same original page, the listed script and its exact request. Changed files, types, addresses or file handling instructions stop the run.'
        : plan.inlineScripts && 'The site marked a script for use within the page. Replay checks its declaration and the addresses, types and contents of all external scripts on that page. Changed file handling instructions stop the run.',
      (plan.usesLegacyScripts ?? plan.scripts?.some(Boolean)) && 'Some pages used an older JavaScript media type. Replay checks the addresses, types and contents of the external scripts on those pages. Changes stop the run.',
      plan.fetchDigests?.length && 'The browser blocked background traffic while the first page opened. Content may differ. Replay must block exactly the same background requests and verify every step again.',
      plan.steps.at(-1)?.sealedPanel && 'Block all new requests before the last expansion. Verify the same button and labelled panel, then stop. Do not enter data or submit anything.',
      plan.steps.some(s => s.protectedAnchor) && 'Focus or hover only on the marked link. Its address is included to check its identity. Never follow it.',
      plan.withheldBag && 'The blocked request matched a shopping bag address. Each run must block it again. The bag may be missing or out of date.',
      plan.menuWait && 'Replay waits up to three seconds for the requested menu section and link. It checks the same control and never repeats the opening action.',
      plan.xhrDigest && (plan.steps[0].menu
        ? 'One blocked request was an XMLHttpRequest. Replay must block it again and verify the menu opening, link and destination. Other menu items may be missing.'
        : 'One blocked request was an XMLHttpRequest. Verify the same denial and which visible items remain. The starting list may be incomplete.'),
      plan.withheldStyles && 'This journey was verified without loading some stylesheets. Layout and available controls may differ from a normal visit. Replay must block the same files on the same pages and verify each action again.',
      plan.inlineStyles && 'A site marked a stylesheet for display within the page. Replay verifies the same stylesheets, contents and file handling instructions on each affected page. Downloads stay blocked.',
      plan.stylePolicy === 2
        ? 'Replay checks same-site stylesheets with a version, theme or display setting against each reviewed page. A changed address, changed file or missing stylesheet stops the run. No operator settings file is needed.'
        : plan.styles && 'Only same-site stylesheets declared in a page may include a short version number. Replay checks their addresses and contents against the reviewed visit and stops on changes.',
      manual, plan.stop.forbid.length ? 'Stop after the last result. Never do the following.' : 'Stop after the last result.',
      ...plan.stop.forbid,
      plan.discovered && 'This ZIP contains one reviewed browser journey. No matching screen reader script is available.',
      plan.discovered && 'Each run opens a new signed-out browser. Confirm the site is back at its starting state before each run.',
      plan.discovered && plan.environment === 'Local' && 'Use the original isolated test site at the exact address above. Ask its operator to reset it before each run.',
      'Use Node 24.19 or later. Run npm ci --ignore-scripts then npx playwright install --only-shell chromium.',
      plan.account && 'Supply a private A11YQUEST_BINDINGS file for the test account before sign-in. See account.txt.',
      cart(plan) ? 'Only on the authorized disposable site, allow one simulated cart change with node replay.mjs --allow-once browser --simulate-cart' :
        'To allow one Playwright visit, run node replay.mjs --allow-once browser',
      reader && 'After browser completion, separately allow one Guidepup Virtual visit with node replay.mjs --allow-once reader',
      'Each run starts fresh. Keep runs/ private. Review any interruption before repeating.',
      'progress.json describes only earlier authoring attempts. An empty list means unexecuted.',
      reference && 'Open native-reference/README.md for the matching ILTS-04 VoiceOver and NVDA scripts and setup. Its revision numbers and historical results belong to that reference alone.',
      'No native reader was run by this interface.',
    ].filter(Boolean).join('\n\n') + '\n';
    if (plan.account) {
      files['account.txt'] = 'Create a private file outside the folder, readable only by you. Set A11YQUEST_BINDINGS to its absolute path. Replace both placeholders with designated test values before allowing one sign-in.\n' +
        json({ project: plan.project, environment: plan.environment, origin: new URL(plan.start).origin,
          account: plan.account, values: { [plan.login.username]: '<test user>', [plan.login.password]: '<test password>' } });
    }
    const inventory = Object.keys(files).sort();
    for (const name of inventory) {
      const path = join(staging.path, name);
      write(path, files[name]);
      utimesSync(path, 0, 0);
    }
    const bytes = archive(staging.path, inventory, 'zip');
    return { filename, inventory, bytes, sha256: digest(bytes), reference };
  } catch (error) {
    if (error.code === 'ENOENT' && ['zip', 'tar'].includes(error.path)) {
      const tool = error.path === 'zip' ? 'Info-ZIP (zip)' : 'system tar';
      throw new Problem('Your journey is saved. Ask your operator to install ' + tool + ' and then choose Review export again.');
    }
    throw error;
  } finally { staging.remove(); }
}
