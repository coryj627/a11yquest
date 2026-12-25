// #261. No child request, stack, response, viewport or release inventory
// enters the predictor. Only call observe after verifying a source script.
import { originTrial } from './pending-origin.mjs';
import { hash } from 'node:crypto';
import { publicAddress } from '../../skills/a11yquest-playwright/scripts/public-guest.mjs';
import { mappingEntries, mappingReport, mappingTrial, requestMapping, watchMapping } from './module-mappings.mjs';

export function predictions(start, shared = false, prepared) {
  const origin = publicAddress(start).origin;
  const owners = new Map(), calls = [], mappings = new Map();
  let skipped = 0, accepted = 0, scripts = 0, ambiguous = false;
  function observe(bytes) {
    if (++scripts > 64 || !bytes.length) {
      skipped++;
      return false;
    }
    let entry;
    // Only the exact buffer analyzed by the isolated worker qualifies.
    if (bytes.length > 65536) entry = prepared?.get(bytes);
    else try { entry = mappingEntries(bytes, shared); } catch { /* Unsupported script. */ }
    if (!entry) {
      skipped++;
      return false;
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
    return true;
  }

  function snapshot() {
    const choices = [];
    for (const { requester, key, site } of calls) {
      const row = mappings.get(key);
      if (!row || requester <= 0 || requester === key || owners.has(row.id)) continue;
      const caller = owners.get(requester), table = owners.get(key);
      // The two offsets come from the verified source alone, before
      // Chromium requests the child. Keep both in the replay fingerprint.
      const together = caller === table;
      if (together && !(shared && Number.isSafeInteger(site) && Number.isSafeInteger(row.site))) continue;
      const target = origin + row.path;
      try { publicAddress(target); } catch { continue; }
      const choice = { requester, key, target, id: row.id, caller, table };
      if (together) Object.assign(choice, { callSite: site, loadSite: row.site });
      choices.push(Object.freeze(choice));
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
  originTrial(insert);
  insert('interactive', '/* scripts */      if (verifyScript) verifyScript(response);',
    "/* author */      const input = kind === 'script' && response.scriptDigest && !response.importDigest;");
  insert('interactive', '      await route.fulfill({ status: 200, ...response });',
    "/* author */      if (kind === 'document') process.emit('prediction-page', target.href);\n" +
    "/* author */      if (input) process.emit('prediction-input', response.body);");
}

export function watchPredictions(t, start) {
  const pending = [];
  const sample = watchMapping(t, (phase, observation) => pending.push({ phase, observation }));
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
  listen('trial-origin', (target, progress, _, observer) => {
    freeze(target);
    progress.sample = when => {
      if (when !== 'pending' || !['lookup', 'connection', 'dispatch', 'waiting'].includes(progress.stage)) return;
      process.emit('mapping-pending', observer?.mappingDocument(), target, progress.stage);
    };
  });
  listen('mapping-stack', (_, target) => freeze(target));
  function compare(observation) {
    const snapshot = active && observation && earlier.get(observation.target);
    if (!snapshot || observation.url !== start) return { measured: false };
    const { choices, single, ...totals } = snapshot;
    const matches = choices.filter(c => c.target === observation.target);
    const request = requestMapping(observation);
    const report = observation.child && mappingReport(observation);
    const result = { measured: true, ...totals, choices: choices.length, exactFiles: matches.length,
      single: !!single, stage: report?.stage ?? request.stage, response: !!report };
    // A match within a set is coverage only. Never use later evidence
    // to elevate one of several candidates to a prediction.
    if (request.mapped && matches.length <= 8) {
      result.mapped = matches.filter(c => requestMapping(observation, c).mapped).length;
      result.requestPredicted = !!single && result.mapped === 1;
      if (report) {
        result.linked = matches.filter(c => mappingReport(observation, c).linked).length;
        result.predicted = !!single && result.linked === 1;
      }
    }
    return result;
  }
  return () => pending.length
    ? { pending: pending.map(({ phase, observation }) => ({ phase, ...compare(observation) })) }
    : compare(sample());
}
