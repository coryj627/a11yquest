import assert from 'node:assert/strict';
import { hash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { fields, lines, text } from './route.mjs';

// Defense in depth for already minimized public or synthetic text. A pattern
// match cannot decide whether a person's name or an arbitrary ID is private.
const sensitive = [
  /@|(?:^|[\s"'(])(?:file:|data:|\/(?:Users|home|private|tmp)\/|[a-z]:[\\/])/i,
  /(?:username|password|passcode|passwd|pwd|cookies?|authorization|token|session(?:[-_ ]?id)?|secret|signature|api[-_ ]?key|access[-_ ]?key|storageState|localStorage|sessionStorage)["']?\s*(?:[:=]|\bis\b)/i,
  /[?&#;](?:code|auth|key|sid|sig|jwt|state|sso|ticket|email|user)=/i,
  /\b(?:bearer|basic)\s+\S{6,}|\b(?:sk-|gh[pousr]_)\w{12,}|eyJ[\w-]+\.[\w-]+\.|BEGIN .*PRIVATE KEY/i,
  /[a-z0-9_-]{40,}|(?:\d[ -]?){13,19}|<\/?[a-z][^>]*>/i,
];
const unsafe = 'Withhold private or uncertain material. Use public examples or named private references.';

export function screen(value) {
  if (value && typeof value === 'object') {
    for (const [key, item] of Object.entries(value)) {
      screen(key);
      if (/username|password|passcode|secret|token|cookie|sessionid|api[-_]?key/i.test(key)) {
        assert((typeof item?.external === 'string' || typeof item?.ref === 'string') &&
          Object.keys(item).length === 1, unsafe);
      }
      screen(item);
    }
    return;
  }
  if (typeof value !== 'string' && typeof value !== 'number') return;
  let candidate = String(value).normalize('NFKC');
  for (let i = 0; i < 3; i++) {
    assert(!sensitive.some(pattern => pattern.test(candidate)), unsafe);
    if (!/%[0-9a-f]{2}/i.test(candidate)) return;
    try { candidate = decodeURIComponent(candidate).normalize('NFKC'); }
    catch { assert.fail(unsafe); }
  }
  assert.fail(unsafe);
}

export function modelContext(input, provider) {
  fields(input, ['purpose', 'goal', 'tasks', 'constraints', 'clarifications', 'observations']);
  assert(['interview', 'mapping', 'reader', 'repair'].includes(input.purpose), 'Identify the model task.');
  const context = { provider: text(provider), purpose: input.purpose };
  if ('goal' in input) context.goal = text(input.goal);
  for (const key of ['tasks', 'constraints', 'clarifications', 'observations']) {
    if (key in input) context[key] = lines(input[key]);
  }
  screen(context);
  return context;
}

// Never spread a private record into a portable artifact. Only counts and
// fixed vocabulary leave the host, including for a failed or repaired run.
export function reportSummary(run) {
  const result = run.unassisted;
  assert(run.target === 'playwright' && run.format === 1 && Array.isArray(run.events) &&
    [run.coverage?.level === 'limited' ? 'limited' : 'completed', 'indeterminate'].includes(result?.outcome) && Array.isArray(result.confirmed),
    'Use a Playwright guest result.');
  const complete = result.outcome !== 'indeterminate';
  assert(complete || Array.isArray(result.unreached), 'Include the unreached steps.');
  const channels = {};
  for (const key of ['browserState', 'domFocus', 'commands', 'readerOutput', 'readerPosition']) {
    channels[key] = [...new Set(run.events.map(event => {
      const state = event[key]?.state;
      if (state === 'notApplicable' || state === 'missing') return state;
      return state === 'observed' || state === 'withheld' ? 'withheld' : 'missing';
    }))];
    if (!channels[key].length) channels[key].push('missing');
  }
  return { target: 'playwright', outcome: result.outcome, repair: Boolean(run.repairOf),
    confirmed: result.confirmed.length, unreached: complete ? 0 : result.unreached.length, channels };
}

function main() {
  const { positionals, values } = parseArgs({ allowPositionals: true, options: {
    provider: { type: 'string' }, report: { type: 'boolean' },
    release: { type: 'string' }, save: { type: 'string' },
  } });
  assert(positionals.length === 1 && Boolean(values.report) !== ('provider' in values), 'Choose one destination.');
  const input = JSON.parse(readFileSync(positionals[0], 'utf8'));
  const payload = values.report ? reportSummary(input) : modelContext(input, values.provider);
  const bytes = JSON.stringify(payload, null, 2) + '\n';
  const digest = hash('sha256', bytes);
  if (values.save === undefined) {
    assert(values.release === undefined, 'Preview before release.');
    console.error(values.report ? 'Portable counts and channel states only.' : 'Proposed external model context.');
    console.error('No files or browser state attached. Check every line. Nothing sent.');
    process.stdout.write(bytes);
    console.error(digest);
    return;
  }
  assert(values.release === digest, 'Review this exact content and destination before release.');
  writeFileSync(values.save, bytes, { flag: 'wx', mode: 0o600 });
  console.log('Private copy saved. Nothing sent.');
}

if (import.meta.main) {
  try { main(); }
  catch (error) {
    console.error(error instanceof assert.AssertionError ? error.message : 'Check the private input and use a new output file.');
    process.exitCode = 1;
  }
}
