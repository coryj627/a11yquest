import assert from 'node:assert/strict';
import { hash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { verify } from '../../a11yquest-interview/scripts/review.mjs';
import { fields, route, text } from '../../a11yquest-interview/scripts/route.mjs';

const read = path => JSON.parse(readFileSync(path, 'utf8'));

function identity(item, roles) {
  fields(item, ['role', 'name']);
  assert(roles.includes(item.role), 'Unsupported control or context.');
  return { role: item.role, name: text(item.name) };
}

const containers = ['dialog', 'region', 'group', 'form', 'navigation', 'main'];
const results = [...containers, 'heading', 'status', 'button', 'link', 'list'];
const controls = ['button', 'link', 'combobox', 'textbox', 'searchbox'];
const words = s => ' ' + s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim() + ' ';

// Fail closed on unfamiliar phrasing. "Cancel" cannot stand in for "Cancel subscription".
function matchesTarget(target, { name, role }) {
  const label = name.toLowerCase();
  const subject = target.toLowerCase();
  const forms = [label, label + ' ' + role];
  if (role === 'searchbox' || role === 'textbox') forms.push(label + ' field', 'header ' + label + ' field');
  for (const form of forms) {
    for (const phrase of [form, 'the ' + form]) {
      if (subject === phrase || (subject.startsWith(phrase) &&
        /^ (in|on|under|within|inside|from) .+/.test(subject.slice(phrase.length)))) return true;
    }
  }
  return false;
}

// Choose the interaction from reviewed intent, never from the observation file.
function operation(step, { role, name }) {
  const { action, variable, methods } = step;
  const input = role === 'textbox' || role === 'searchbox';
  if (variable) {
    assert('value' in variable, 'Private bindings need a prepared environment.');
    assert(!methods.length, 'This value entry method needs a separate implementation.');
    if (role === 'combobox' && ['Change selection', 'Select', 'Choose'].includes(action)) return 'selectOption';
    if (input && action === 'Enter') return 'fill';
    if (input && action === 'Type') return 'pressSequentially';
    assert.fail('Unsupported value interaction.');
  }
  if (action === 'Press Enter' || (action === 'Activate' && methods.includes('Press Enter'))) {
    assert(!methods.length || methods.includes('Press Enter'), 'Enter is outside the approved methods.');
    assert(input || role === 'button' || role === 'link', 'Unsupported Enter target.');
    return 'press';
  }
  assert(['Activate', 'Click'].includes(action) && ['button', 'link'].includes(role),
    'Unsupported activation. Keep this step pending.');
  const clicks = ['Click', 'Click ' + name, 'Activate ' + name, 'Use the ' + name + ' ' + role,
    'Click the ' + name + ' ' + role];
  assert(!methods.length || methods.some(m => clicks.includes(m)), 'No supported approved click method.');
  return 'click';
}

function bind(step, observation, journey) {
  fields(observation, ['path', 'control', 'within', 'shows', 'hides', 'url']);
  assert(step.path === observation.path, 'Missing, reordered or substituted step.');
  const control = identity(observation.control, controls);
  const name = words(control.name);
  assert(name.trim() && matchesTarget(step.target, control), 'Check the accessible name against the approved target.');
  assert(!journey.stop.forbid.some(f => words(f).includes(name)), 'The control conflicts with a prohibition.');
  const within = observation.within === undefined ? undefined : identity(observation.within, containers);
  if (words(step.target).includes(' dialog ')) {
    assert(within?.role === 'dialog', 'Identify the named dialog containing this control.');
  }
  const input = operation(step, control);
  if (input === 'press') assert(!journey.stop.forbid.some(f => words(f).includes(' enter ')),
    'Enter conflicts with a prohibition.');
  const binding = { path: step.path, instruction: step.instruction, methods: step.methods,
    outcome: step.outcome, control, within, input };
  if (step.variable) {
    assert(!('shows' in observation || 'hides' in observation || 'url' in observation),
      'A value step must verify the value on its own control.');
    return { ...binding, value: String(step.variable.value), change: step.action === 'Change selection' };
  }

  assert(('shows' in observation) !== ('hides' in observation), 'Verify exactly one visible state transition.');
  if ('shows' in observation) {
    binding.shows = identity(observation.shows, results);
  } else {
    binding.hides = identity(observation.hides, containers);
    assert(within && within.role === binding.hides.role && within.name === binding.hides.name,
      'Dismiss only the named containing region.');
  }
  if ('url' in observation) {
    const to = URL.parse(text(observation.url));
    assert(to && !to.username && !to.password && to.origin === new URL(journey.start.url).origin,
      'Use the exact same-origin destination.');
    binding.url = to.href;
  }
  if (control.role === 'link') assert(binding.url, 'Confirm the link destination.');
  return binding;
}

export function compile(reviewed, observed, previous) {
  verify(reviewed);
  const { definition } = reviewed.draft;
  const { journey } = definition;
  const { id, revision, start } = journey;
  const actions = route(definition);
  const reviewKey = reviewed.review.key;
  if (observed === undefined) {
    return { reviewKey, start, forbid: journey.stop.forbid, steps: actions.map(
      ({ path, instruction, methods, outcome }) => ({ path, instruction, methods, outcome })) };
  }
  fields(observed, ['reviewKey', 'steps']);
  assert(observed.reviewKey === reviewKey, 'Observe the exact reviewed revision.');
  assert(Array.isArray(observed.steps) && observed.steps.length === actions.length,
    'Supply one observation for every expanded step in order.');
  const url = new URL(start.url);
  assert(url.protocol === 'https:' || ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname),
    'Use HTTPS or a loopback test site.');
  const conditions = start.conditions.map(c => c.toLowerCase());
  const guest = ['fresh guest session', 'guest, signed out'];
  assert(conditions.some(c => guest.includes(c)) &&
    conditions.every(c => [...guest, 'fresh browser session'].includes(c)), 'Only fresh guest journeys are supported.');
  let dialog;
  const steps = actions.map((step, i) => {
    try {
      const bound = bind(step, observed.steps[i], journey);
      if (dialog) assert(bound.within?.role === 'dialog' && bound.within.name === dialog,
        'Keep the interaction inside the dialog just opened.');
      if (bound.shows?.role === 'dialog') dialog = bound.shows.name;
      if (bound.hides?.role === 'dialog') dialog = undefined;
      return bound;
    } catch (error) {
      if (!(error instanceof assert.AssertionError)) throw error;
      assert.fail('Step ' + (i + 1) + '. ' + error.message);
    }
  });
  const plan = { journey: { id, revision }, reviewKey, start: url.href, conditions: start.conditions,
    stop: journey.stop, steps };
  if (previous !== undefined) {
    assert(previous.reviewKey === reviewKey && previous.unassisted?.outcome === 'indeterminate' &&
      typeof previous.scriptSha256 === 'string' && /^[a-f0-9]{64}$/.test(previous.scriptSha256) &&
      typeof previous.run === 'string' && /^[a-f0-9-]{36}$/.test(previous.run),
      'Link a repair to an interrupted run of this exact reviewed journey.');
    plan.repairOf = { run: previous.run, scriptSha256: previous.scriptSha256 };
  }
  return plan;
}

function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true, options: { 'repair-of': { type: 'string' } },
  });
  const [record, observations, output] = positionals;
  if (positionals.length === 1 && !('repair-of' in values)) {
    console.log(JSON.stringify(compile(read(record)), null, 2));
    return;
  }
  assert(positionals.length === 3, 'Supply the reviewed file, observation file and new output directory.');
  const plan = compile(read(record), read(observations), 'repair-of' in values ? read(values['repair-of']) : undefined);
  // The template is trusted. User and page strings appear only as serialized
  // data. A replacement function also preserves literal $ replacement tokens.
  const template = readFileSync(new URL('../assets/journey.spec.mjs.in', import.meta.url), 'utf8');
  const script = template.replace('/* PLAN */', () => JSON.stringify(plan, null, 2));
  mkdirSync(output, { mode: 0o700 });
  writeFileSync(join(output, 'journey.spec.mjs'), script, { flag: 'wx', mode: 0o600 });
  console.log('Generated an unexecuted test. Review the actions before separately permitting a run.');
  console.log(hash('sha256', script));
}

if (import.meta.main) {
  try { main(); }
  catch (error) {
    console.error(error instanceof assert.AssertionError ? error.message :
      error.code === 'EEXIST' ? 'Choose an unused output folder.' : 'Check the command and private JSON files.');
    process.exitCode = 1;
  }
}
