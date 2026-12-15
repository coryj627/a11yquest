import assert from 'node:assert/strict';

// The draft is screened JSON, never browser code. Reject unknown fields so
// reviewers cannot silently miss a method, prohibition or permission flag.
export function fields(item, keys) {
  assert(item && typeof item === 'object' && !Array.isArray(item), 'Supply a record.');
  if (keys) assert(Object.keys(item).every(k => keys.includes(k)), 'Remove unsupported fields from the draft.');
}

export function text(value) {
  assert(typeof value === 'string' && value.trim() && !/[\p{Cc}\u2028\u2029\u202a-\u202e\u2066-\u2069]/u.test(value),
    'Use nonempty, single-line text.');
  return value;
}

export function lines(values) {
  assert(Array.isArray(values), 'Supply an ordered list.');
  return values.map(text);
}

function identity({ id, revision }) {
  assert(!text(id).includes('/'), 'Keep slashes out of step and journey IDs.');
  assert(Number.isSafeInteger(revision) && revision > 0, 'Use an exact positive revision.');
  return id + '@' + revision;
}

function bindings(record, resolve) {
  fields(record);
  return new Map(Object.entries(record).map(([name, value]) => [text(name), resolve(value)]));
}

function displayValue(variable) {
  fields(variable, ['value', 'external']);
  assert(Object.keys(variable).length === 1, 'Choose either a literal or a named private value.');
  if ('external' in variable) return 'private value “' + text(variable.external) + '”';
  const value = variable.value;
  if (typeof value === 'boolean' || Number.isFinite(value)) return String(value);
  return '“' + text(value) + '”';
}

// Resolve format 1 for both review and generation. Bind inputs in the caller's scope before
// entering each pinned sequence, including when the same pin is used twice.
export function route(definition) {
  fields(definition, ['format', 'journey', 'sequences']);
  const { format, journey, sequences } = definition;
  assert(format === 1 && Array.isArray(sequences), 'Use format 1 and supply the required sequences.');
  fields(journey, ['id', 'revision', 'parent', 'copiedFrom', 'start', 'variables', 'steps', 'stop']);
  identity(journey);
  const { start, steps, stop, parent, copiedFrom } = journey;
  assert(!(parent && copiedFrom), 'A revision and a copy have different histories.');
  for (const source of [parent, copiedFrom]) {
    if (source === undefined) continue;
    fields(source, ['id', 'revision']);
    identity(source);
    assert(parent ? parent.id === journey.id && parent.revision < journey.revision
      : copiedFrom.id !== journey.id && journey.revision === 1, 'Check the source journey and revision.');
  }
  fields(start, ['url', 'conditions']);
  const url = URL.parse(text(start.url));
  assert(url && /^https?:\/\/[^/\\\s]/i.test(start.url) && !url.username && !url.password,
    'Supply a complete HTTP or HTTPS starting address without sign-in details.');
  assert(lines(start.conditions).length, 'Describe the starting conditions.');
  fields(stop, ['after', 'forbid']);
  lines(stop.forbid);
  assert(Array.isArray(steps) && steps.length && steps.at(-1)?.id === text(stop.after),
    'End the journey at the requested last step.');

  const library = new Map();
  for (const sequence of sequences) {
    fields(sequence, ['id', 'revision', 'inputs', 'steps']);
    const key = identity(sequence);
    assert(!library.has(key), 'Include each sequence revision only once.');
    assert(new Set(lines(sequence.inputs)).size === sequence.inputs.length, 'Use unique sequence inputs.');
    library.set(key, sequence);
  }

  const actions = [];
  const active = new Set();
  const used = new Set();
  let remaining = 1000;
  function expand(steps, scope, prefix = '') {
    assert(Array.isArray(steps) && steps.length, 'Include a step in every route.');
    const ids = new Set();
    function resolve(reference) {
      fields(reference, ['ref']);
      assert(scope.has(text(reference.ref)), 'Bind each value in the current step or sequence.');
      return scope.get(reference.ref);
    }
    for (const step of steps) {
      assert(remaining-- > 0, 'Split this route before reviewing more than 1,000 steps and calls.');
      const id = text(step?.id);
      assert(!id.includes('/') && !ids.has(id), 'Give each step a unique ID without slashes.');
      ids.add(id);
      if ('use' in step) {
        fields(step, ['id', 'use', 'with']);
        fields(step.use, ['id', 'revision']);
        const key = identity(step.use);
        assert(library.has(key) && !active.has(key), 'Restore the exact sequence revision and remove circular calls.');
        const { steps, inputs } = library.get(key);
        const args = bindings(step.with, resolve);
        assert(inputs.length === args.size && inputs.every(input => args.has(input)),
          'Provide exactly the inputs required by the shared steps.');
        used.add(key);
        active.add(key);
        expand(steps, args, prefix + id + '/');
        active.delete(key);
      } else {
        fields(step, ['id', 'action', 'target', 'value', 'methods', 'outcome']);
        const action = text(step.action);
        const target = text(step.target);
        let instruction = action + ' ' + target;
        const variable = 'value' in step ? resolve(step.value) : undefined;
        if (variable) {
          const value = displayValue(variable);
          if (action === 'Change selection') instruction = 'Change the selection in ' + target + ' to ' + value;
          else if (['Enter', 'Type', 'Select', 'Choose'].includes(action)) instruction = action + ' ' + value + ' in ' + target;
          else instruction += ' with ' + value;
        }
        const methods = 'methods' in step ? lines(step.methods) : [];
        assert(!('methods' in step) || methods.length, 'List an allowed method or leave methods unrestricted.');
        actions.push({ path: prefix + id, action, target, variable,
          instruction: instruction + '.', methods, outcome: text(step.outcome) });
      }
    }
  }
  expand(steps, bindings(journey.variables, variable => {
    displayValue(variable);
    return variable;
  }));
  assert(used.size === library.size, 'Include only shared revisions used by this journey.');
  return actions;
}
