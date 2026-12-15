import { isDeepStrictEqual } from 'node:util';

const checkpoints = [
  ['prepare/open', 'homepage'],
  ['prepare/open', 'entry'],
  ['prepare/open', 'dialog'],
  ['prepare/choose', 'selection'],
  ['cancel', 'cancellation'],
  ['cancel', 'final'],
];

// Compare the observations separately from run IDs, timestamps and collection cost.
function fields(event) {
  const { url, title, aria, controls } = event.browserState.value ?? {};
  if (!url || typeof title !== 'string' || !Array.isArray(aria) || !Array.isArray(controls)
      || !event.domFocus.value?.tag || !Array.isArray(event.commands.value)) {
    throw new Error('Incomplete observation payload.');
  }
  return { url, title, controls, aria, domFocus: event.domFocus.value, commands: event.commands.value };
}

export function compare(runs) {
  if (runs.length < 2) throw new Error('At least two fresh replays are required.');
  const baseline = runs[0];
  if (baseline.format !== 1 || baseline.target !== 'playwright' || !baseline.series) {
    throw new Error('Expected Playwright evidence format 1.');
  }
  return runs.map((run, index) => {
    for (const key of ['format', 'series', 'scriptSha256', 'journey', 'target', 'environment', 'sources']) {
      if (!run[key] || !isDeepStrictEqual(run[key], baseline[key])) throw new Error(`Different ${key}.`);
    }
    if (run.topic !== baseline.topic || !isDeepStrictEqual(run.dependencies, baseline.dependencies)) {
      throw new Error('Different topic or dependencies.');
    }
    if (run.run !== index + 1 || run.attempt !== 1 || run.journeyStatus !== 'passed'
        || run.events.length !== checkpoints.length) {
      throw new Error(`Expected complete, unretried replay ${index + 1}.`);
    }
    const differences = [];
    let captureMs = 0;
    for (const [i, [step, checkpoint]] of checkpoints.entries()) {
      const event = run.events[i];
      if (event.ordinal !== i + 1 || event.step !== step || event.checkpoint !== checkpoint
          || event.phase !== 'unassisted' || event.readerPosition.state !== 'notApplicable'
          || event.readerOutput.state !== 'notApplicable'
          || !Number.isFinite(event.captureMs) || event.captureMs < 0
          || [event.browserState, event.domFocus, event.commands].some(c => c.state !== 'observed')) {
        throw new Error(`Replay ${run.run} has incomplete or incompatible evidence at ${checkpoint}.`);
      }
      captureMs += event.captureMs;
      const before = fields(baseline.events[i]);
      const after = fields(event);
      const changed = Object.keys(before).filter(key => !isDeepStrictEqual(before[key], after[key]));
      if (changed.length) differences.push({ checkpoint, changed });
    }
    return { run: run.run, captureMs, differences };
  });
}
