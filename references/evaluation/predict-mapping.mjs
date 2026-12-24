// #261. No child request, stack, response, viewport or release inventory
// enters the predictor. Only call observe after verifying a source script.
import { hash } from 'node:crypto';
import { publicAddress } from '../../skills/a11yquest-playwright/scripts/public-guest.mjs';
import { mappingEntries, mappingReport, mappingTrial, watchMapping } from './module-mappings.mjs';

export function predictions(start) {
  const origin = publicAddress(start).origin;
  const owners = new Map(), calls = [], mappings = new Map();
  let skipped = 0, accepted = 0, scripts = 0, ambiguous = false;
  function observe(bytes) {
    if (++scripts > 64 || !bytes.length || bytes.length > 65536) {
      skipped++;
      return;
    }
    let entry;
    try { entry = mappingEntries(bytes); } catch { /* Unsupported script. */ }
    if (!entry) {
      skipped++;
      return;
    }
    accepted++;
    const digest = hash('sha256', bytes);
    for (const key of entry.keys) {
      if (owners.has(key)) ambiguous = true;
      owners.set(key, digest);
    }
    for (const row of entry.rows) {
      if (mappings.has(row.key)) ambiguous = true;
      mappings.set(row.key, row);
    }
    calls.push(...entry.requests);
  }

  function snapshot() {
    const choices = [];
    for (const { requester, key } of calls) {
      const row = mappings.get(key);
      if (!row || requester <= 0 || owners.get(requester) === owners.get(key) || owners.has(row.id)) continue;
      const target = origin + row.path;
      try { publicAddress(target); } catch { continue; }
      choices.push(Object.freeze({ requester, key, target, id: row.id,
        caller: owners.get(requester), table: owners.get(key) }));
    }
    const single = !ambiguous && skipped === 0 && calls.length === 1 && choices.length === 1 ? choices[0] : undefined;
    return Object.freeze({ accepted, skipped, ambiguous, calls: calls.length, rows: mappings.size,
      choices: Object.freeze(choices), single });
  }
  return { observe, snapshot };
}

// Passive measurement on a disposable copy of the ordinary guest. Snapshot
// before handing each declared script to the browser. Freeze the earlier of
// the Playwright route and native request observations for each address.
export function predictionTrial(insert) {
  mappingTrial(insert);
  insert('interactive', '/* scripts */      if (verifyScript) verifyScript(response);',
    "/* author */      const input = kind === 'script' && response.scriptDigest && !response.importDigest;");
  insert('interactive', '      await route.fulfill({ status: 200, ...response });',
    "/* author */      if (kind === 'document') process.emit('prediction-page', target.href);\n" +
    "/* author */      if (input) process.emit('prediction-input', response.body);");
  insert('interactive', '      response ??= await read(target, kind, false, resourceProgress);',
    "/* author */      if (kind === 'script') process.emit('prediction-route', target.href);");
}

export function watchPredictions(t, start) {
  const sample = watchMapping(t);
  const predictor = predictions(start);
  const earlier = new Map();
  let pages = 0, active = false, latest = predictor.snapshot();
  function listen(event, callback) {
    process.on(event, callback);
    t.after(() => process.off(event, callback));
  }
  function freeze(url) {
    if (active && !earlier.has(url)) earlier.set(url, latest);
  }
  listen('prediction-page', url => { active = ++pages === 1 && url === start; });
  listen('prediction-input', bytes => {
    if (!active) return;
    predictor.observe(bytes);
    latest = predictor.snapshot();
  });
  listen('prediction-route', freeze);
  listen('mapping-stack', (_, target) => freeze(target));
  return () => {
    const observation = sample();
    const snapshot = active && observation && earlier.get(observation.target);
    if (!snapshot || observation.url !== start) return { measured: false };
    const { choices, single, ...totals } = snapshot;
    const matches = choices.filter(c => c.target === observation.target);
    const report = mappingReport(observation);
    const result = { measured: true, ...totals, choices: choices.length, exactFiles: matches.length,
      single: !!single, stage: report.stage };
    // A match within a set is coverage only. Never use later evidence
    // to elevate one of several candidates to a prediction.
    if (report.linked && matches.length <= 8) {
      result.linked = matches.filter(c => mappingReport(observation, c).linked).length;
      result.predicted = !!single && result.linked === 1;
    }
    return result;
  };
}
