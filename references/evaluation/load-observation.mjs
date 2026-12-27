// #305. Observe the paired guest without changing its single-file predictor.
// The observer sees verified startup buffers and Chromium notifications.
// It has no route, response callback, or way to populate a delivery proof.
import { diagnoseScriptSource } from '../../skills/a11yquest-playwright/scripts/script-source-diagnostic.mjs';
import { boundedInventory } from './bounded-inventory.mjs';
import { positionGroups, prepareStartup } from './first-visit.mjs';
import { startupWorker } from './mapped-delivery.mjs';
import { requestMapping } from './module-mappings.mjs';
import { stopBeforeDynamic } from './pending-pair.mjs';
import { predictions } from './predict-mapping.mjs';

export function observeLoad(insert) {
  stopBeforeDynamic(insert);
  prepareStartup(insert, 'measurement');
  insert('interactive', "  await context.route('**/*', async route => {", [
    '  const measurement = {};',
    "  process.emit('trial-load', measurement, start, initiators, styles, counts, stopped);",
    "  requireScope(!!measurement.prepare, 'unverified', 'script');",
  ].join('\n'));
}

const original = request => ['parser', 'preload'].includes(request?.reason);

function inventoryAtRequest({ doc, page, inputs, set, counts }) {
  const tags = page?.scriptHints?.scripts.length;
  const confirmed = inputs.filter(url => doc.requests.get(url)?.received).length;
  const { accepted, skipped, calls, choices, ambiguous } = set;
  const report = { tags, handed: inputs.length, confirmed, accepted, skipped, calls,
    candidates: choices.length, addresses: new Set(choices.map(c => c.target)).size };
  if (!tags || page.sealed || page.url !== doc.url || page.body !== doc.deliveries.get(doc.url) ||
      !doc.requests.get(doc.url)?.received) report.stop = 'document';
  else if (tags !== inputs.length || confirmed !== tags || !counts.preloadReceived ||
      inputs.some(url => !original(doc.requests.get(url)))) report.stop = 'startup';
  else if (ambiguous || skipped !== 1 || accepted !== tags - 1) report.stop = 'ownership';
  else if (calls > 32 || !choices.length || choices.length > 12) report.stop = 'bounds';
  else report.stop = positionGroups(choices).rule;
  return report;
}

function compare({ doc, page, observer, target, request, set, loader }, inventory) {
  if (inventory.stop) return { stage: inventory.stop };
  if (!request.before || !request.stack || observer.explain(target) !== 'externalScript' ||
      diagnoseScriptSource(page, page, target) !== 'missing') return { stage: 'source' };
  // Only the independently checked loader may lack a module registration.
  if (request.stack.frames[0]?.url !== loader) return { stage: 'loader' };
  const choices = set.choices.filter(choice => choice.target === target);
  const evidence = { url: doc.url, target, ...request.stack };
  const stages = choices.map(choice => requestMapping(evidence, choice, true).stage);
  const exact = stages.filter(stage => stage === 'mapped').length;
  const selected = exact === 1 ? choices[stages.indexOf('mapped')] : undefined;
  return { stage: selected ? 'mapped' : 'position', stages, exact, selected };
}

function evaluate(snapshot) {
  const inventory = snapshot.set ? inventoryAtRequest(snapshot) : { stop: 'startup' };
  // Only the private comparison needs the choice. Keep it out of reports.
  const { selected, ...result } = compare(snapshot, inventory);
  return { inventory, result, selected };
}

// Both delivery experiments use the same registration, inventory and
// position checks. The group trial already has a full startup predictor.
export function comparisonSource() {
  return [
    'const original = ' + original.toString() + ';',
    inventoryAtRequest, compare, evaluate,
  ].join('\n');
}

// Keep the same request-time observer in the disposable ZIP. It can
// inspect the existing hold, but cannot deliver a response.
export function monitorSource() {
  return [
    'function monitorStartup(tools, stats, synchronize, publish) {',
    'const { predictions, requestMapping } = tools;',
    positionGroups, comparisonSource(), loadObserver,
    'return loadObserver(tools.inventory(stats), stats, synchronize, publish);',
    '}',
  ].join('\n');
}

function loadObserver(parser, stats, synchronize, publish) {
  function attach(measurement, start, observer, styles, counts, signal) {
    const { session, current } = observer.native;
    const predictor = predictions(start, true, parser.entries);
    const inputs = [], rows = [];
    let doc, loader, before, observed = 0;
    // Only the isolated comparison can finish a previously admitted parse.
    // Keep the original observer and its request-time results independent.
    const sync = synchronize?.(measurement, signal, snapshot =>
      evaluate({ ...snapshot, set: before, loader }));
    measurement.prepare = async (url, bytes, stopped) => {
      if (!doc || doc !== current() || doc.url !== start || signal !== stopped || rows.length ||
          !original(doc.requests.get(url))) throw Error('Unverified startup source');
      await parser.prepare(bytes, signal);
      if (doc !== current() || (rows.length && !sync)) throw Error('Startup changed');
    };
    function delivery(type, url) {
      if (type === 'Document' && url === start) doc = current();
      if (type !== 'Script' || signal.aborted || !doc || doc !== current()) return;
      inputs.push(url);
      if (!predictor.observe(doc.deliveries.get(url))) loader = url;
      before = predictor.snapshot();
    }
    // Run synchronously at the native request. A later handoff, receipt
    // or response pause cannot repair this comparison.
    function inspect(event) {
      if (event.type !== 'Script' || signal.aborted || !doc || current() !== doc) return;
      const target = event.request.url;
      const request = doc.requests.get(target);
      if (!request || request.requestId !== event.requestId || original(request)) return;
      if (++observed > 6) return;
      const began = performance.now();
      const snapshot = { doc, page: styles.trialDocument(), styles, observer, inputs, counts,
        target, request, set: before, loader };
      const { inventory, result } = evaluate(snapshot);
      const us = Math.ceil((performance.now() - began) * 1000);
      rows.push({ target, request, before, inventory, result, us });
      sync?.begin(snapshot, { inventory, ...result, us }, began);
    }
    session.on('trial-delivery', delivery);
    session.on('Network.requestWillBeSent', inspect);
    function detach() {
      session.off('trial-delivery', delivery);
      session.off('Network.requestWillBeSent', inspect);
    }
    signal.addEventListener('abort', () => {
      detach();
      const report = { worker: { ...stats.inventory }, observed };
      if (sync) report.sync = sync.finish();
      if (!publish) return;
      publish(report);
      // Never report the checked prefix as the whole group.
      if (observed > rows.length) report.stop = 'overflow';
      else if (!doc || current() !== doc) report.stop = 'document';
      if (report.stop || !rows.length) return;
      report.common = !!before && rows.every(row => row.before === before);
      report.checks = rows.map(({ target, request, inventory, result, us }) => ({
        inventory, ...result, us, held: request.held === true && doc.requests.get(target) === request &&
          !request.received && !doc.deliveries.has(target),
      }));
    }, { once: true });
    return detach;
  }
  return attach;
}

export function watchLoad(t, synchronize) {
  let report;
  const stats = {};
  const parser = boundedInventory(startupWorker({ selective: true }),
    new URL('../ilts-04/package.json', import.meta.url), stats, 'budget');
  const attach = loadObserver(parser, stats, synchronize, value => { report = value; });
  process.once('trial-load', attach);
  t.after(() => process.off('trial-load', attach));
  return () => {
    const value = report;
    report = undefined;
    return value;
  };
}
