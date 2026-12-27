// #315. In a disposable copy only, join the bounded startup comparison
// to the existing selective six-file trial. It still requires the synthetic
// origin, simulated DNS and HTTPS, and a bound disconnected browser.
import { selectiveTrial } from './first-visit.mjs';
import { comparisonSource } from './load-observation.mjs';
import { synchronize } from './startup-sync.mjs';
import { deliveryGuards, installMeasurement } from './sync-delivery.mjs';

export function syncGroup(insert, { reuse = false } = {}) {
  selectiveTrial(insert, reuse);
  deliveryGuards(insert);
  insert('interactive', 'export async function protectInteractive', [
    'function startupEvaluator(requestMapping) {', comparisonSource(), 'return evaluate;', '}',
    synchronize, overlappingScripts,
  ].join('\n'));
  installMeasurement(insert, overlappingScripts);
  if (reuse) insert('interactive', "  await context.route('**/*', async route => {",
    "  page.once('close', trial.cancelInventory);");
  // The original predictor consumes each startup buffer once. Compare
  // the initial and completed inventories without running a second worker.
  insert('interactive', '    request(url, observer) {', [
    '    startup() { return { set: before, loader: unclassified[0] }; },',
    '    async request(url, observer, measurement) {',
  ].join('\n'), '');
  // An admitted worker can finish between request observation and hold.
  // Only the first request may present its original snapshot here. The
  // timed comparison must still match it to the entire final prediction.
  insert('interactive', "        check(preload.doc === doc && preload.request.received && set === before && origin === 'externalScript');", [
    "        check(preload.doc === doc && preload.request.received && origin === 'externalScript' &&",
    '          (set === before || measurement.original(url, request, set)));',
  ].join('\n'), '');
  // Wait after matching the original call, before sealing ownership or
  // populating any response proof. Each sibling takes this same path.
  insert('interactive', '      const [selected] = matches;', [
    '      const [selected] = matches;',
    '      await measurement.bind(url, selected);',
  ].join('\n'), '');
  insert('interactive', "      if (kind === 'script') scripts.position(target.href, trial.request(target.href, initiators));", [
    "      if (kind === 'script') {",
    '        const position = await trial.request(target.href, initiators, measurement);',
    '        stopped.throwIfAborted();',
    '        scripts.position(target.href, position);',
    '      }',
  ].join('\n'), '');
  insert('interactive', '      trial.confirm();', '      measurement.confirm();');
}

function overlappingScripts(start, observer, styles, counts, signal, stop, trial) {
  const { session, current } = observer.native;
  const { isDeepStrictEqual } = process.getBuiltinModule('node:util');
  const evaluate = startupEvaluator(forecastTools().requestMapping);
  const measurement = { stop };
  const ready = Promise.withResolvers();
  const members = new Map();
  const stats = counts.group = { observed: 0, bound: 0, released: 0 };
  let first, verifiedPredictions, confirmed = false;
  const sync = synchronize(measurement, signal, sample, verified);

  function refuse(reason) {
    if (!signal.aborted) stats.stop = reason;
    stop();
    return false;
  }
  function sample(snapshot) {
    const inputs = [...snapshot.doc.deliveries.keys()].filter(url =>
      snapshot.doc.requests.get(url)?.type === 'Script');
    const { set, loader } = trial.startup();
    const comparison = evaluate({ ...snapshot, set, loader, inputs });
    // Include comparison of the entire prediction set in the 250 ms
    // decision. The last admitted worker cannot add a new eligible call.
    if (set.calls !== snapshot.set.calls || !isDeepStrictEqual(set.choices, snapshot.set.choices)) {
      return { inventory: comparison.inventory, result: { stage: 'inventory' } };
    }
    return comparison;
  }
  function verified(report, held) {
    counts.sync = report;
    if (!held(first.target)) return refuse('identity');
    verifiedPredictions = trial.startup().set;
    ready.resolve();
  }
  function samePage() {
    return !signal.aborted && current() === first.doc && first.doc.frame === first.frame &&
      first.doc.loader === first.loader && first.page === styles.trialDocument() && !first.page.sealed;
  }
  function observe(event) {
    if (signal.aborted || confirmed) return;
    // While the startup check is outstanding, synchronize rejects ALL
    // additional traffic, including requests for predicted addresses.
    if (first && !verifiedPredictions) return;
    const doc = current(), target = event.request.url;
    const request = doc?.requests.get(target);
    if (!first && (event.type !== 'Script' || ['parser', 'preload'].includes(request?.reason))) return;
    if (stats.released) return refuse('late');
    if (members.size >= 6) return refuse('limit');
    if (event.type !== 'Script' || !request || request.reason || request.requestId !== event.requestId ||
        !request.before || !request.stack || members.has(target) || doc.url !== start) return refuse('request');
    if (first && (!samePage() || request.before !== verifiedPredictions ||
        !verifiedPredictions.choices.some(choice => choice.target === target))) return refuse('prediction');
    members.set(target, { request, id: request.requestId, stack: request.stack, set: request.before });
    stats.observed++;
    if (first) return;
    const began = performance.now();
    first = { doc, page: styles.trialDocument(), styles, observer, counts, request, target,
      set: request.before, frame: doc.frame, loader: doc.loader, prior: doc.requests.size - 1 };
    const { inventory, result } = sample(first);
    sync.begin(first, { inventory, ...result, us: Math.ceil((performance.now() - began) * 1000) }, began);
  }
  session.on('Network.requestWillBeSent', observe);
  signal.addEventListener('abort', () => {
    session.off('Network.requestWillBeSent', observe);
    counts.sync = sync.finish();
    ready.resolve();
  }, { once: true });

  function matched(url) {
    const entry = members.get(url);
    if (!entry || entry.sent || !verifiedPredictions || !samePage()) return false;
    const { doc } = first, { request } = entry;
    return doc.requests.size === first.prior + members.size && doc.requests.get(url) === request &&
      request.requestId === entry.id && request.held && !request.received && !doc.deliveries.has(url) &&
      request.stack === entry.stack && request.before === entry.set && trial.startup().set === verifiedPredictions;
  }
  measurement.original = (url, request, set) => !verifiedPredictions && first?.target === url &&
    first.request === request && first.set === set && samePage();
  measurement.bind = async (url, selected) => {
    const entry = members.get(url);
    if (!entry || entry.bound) return refuse('binding');
    if (url === first.target) {
      // Admission has frozen. Drain only the existing queue and await
      // worker exit under the original running timer and traffic guard.
      if (trial.finishInventory) await trial.finishInventory();
      signal.throwIfAborted();
      measurement.held(url, selected);
      await ready.promise;
    }
    signal.throwIfAborted();
    if (!matched(url) || !verifiedPredictions.choices.some(c => isDeepStrictEqual(c, selected))) return refuse('binding');
    entry.bound = true;
    stats.bound++;
  };
  const eligible = url => members.get(url)?.bound && matched(url);
  measurement.allowed = (kind, url) => !measurement.frozen ||
    (kind === 'script' ? eligible(url) : confirmed && kind === 'document');
  const { admit, handoff, active } = measurement;
  measurement.active = () => verifiedPredictions ? !signal.aborted : active();
  measurement.admit = (url, bytes, doc) => {
    if (!verifiedPredictions) return admit(url, bytes, doc);
    if (!eligible(url)) refuse('identity');
  };
  measurement.handoff = (kind, url, bytes) => {
    if (!verifiedPredictions) return handoff(kind, url, bytes);
    if (kind === 'document') return confirmed;
    if (kind !== 'script' || !eligible(url)) return refuse('identity');
    members.get(url).sent = true;
    stats.released++;
    return true;
  };
  measurement.confirm = () => {
    if (confirmed) return;
    if (!verifiedPredictions || members.size !== stats.released ||
        [...members.values()].some(entry => !entry.sent || !entry.request.received)) {
      return refuse('incomplete');
    }
    confirmed = true;
  };
  return measurement;
}
