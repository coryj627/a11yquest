// #311. Only the paired, disconnected synthetic trial can resume after
// #307. Embed the comparison in both guests before generating the ZIP.
import { prepareStartup, synchronizedTrial } from './first-visit.mjs';
import { monitorSource } from './load-observation.mjs';
import { guardStartup, synchronize } from './startup-sync.mjs';

export function syncDelivery(insert) {
  synchronizedTrial(insert);
  prepareStartup(insert, 'measurement');
  deliveryGuards(insert);
  insert('interactive', 'export async function protectInteractive',
    [monitorSource(), synchronize, singleDependency].join('\n'));
  installMeasurement(insert, singleDependency);
  insert('interactive', "      if (kind === 'script') trial.request(target.href, initiators);", [
    "      if (kind === 'script') {",
    '        const selected = trial.request(target.href, initiators);',
    '        if (selected) await measurement.wait(target.href, selected);',
    '        stopped.throwIfAborted();',
    '      }',
  ].join('\n'), '');
}

export function deliveryGuards(insert) {
  guardStartup(insert, true);
  insert('interactive', '    entry.resolve(network.get(event.networkId));',
    '    doc.requests.get(event.request.url).held = true;');
  insert('static-styles', '    document(url, body) {', '    trialDocument: () => current,');
}

export function installMeasurement(insert, measure) {
  insert('interactive', "  await context.route('**/*', async route => {", [
    "  requireScope(counts.boundBrowser === true, 'unverified', 'script');",
    '  const measurement = ' + measure.name + '(start, initiators, styles, counts, stopped,',
    "    () => outside('unverified', 'script'), trial);",
  ].join('\n'));
}

function singleDependency(start, observer, styles, counts, signal, stop) {
  const measurement = { stop };
  const ready = Promise.withResolvers();
  const { session } = observer.native;
  let matches, sent = false;
  const monitor = monitorStartup(forecastTools(), counts,
    (...args) => synchronize(...args, verified), report => { counts.sync = report.sync; });
  const detach = monitor(measurement, start, observer, styles, counts, signal);
  signal.addEventListener('abort', () => ready.resolve(false), { once: true });

  // The monitor stops on any failure. Success can resume only the
  // exact held request, under the original document and startup evidence.
  function verified(report, stillHeld) {
    detach();
    counts.sync = report;
    matches = stillHeld;
    session.on('Network.requestWillBeSent', stop);
    ready.resolve(true);
  }
  function same(url) {
    return !sent && !signal.aborted && matches?.(url);
  }
  // No additional host lookup, including while waiting for the child.
  // Ordinary navigation still requires the existing approved click.
  measurement.allowed = (kind, url) => !measurement.frozen ||
    (kind === 'script' ? same(url) : sent && kind === 'document');
  measurement.wait = async (url, selected) => {
    if (!measurement.frozen || matches) return stop();
    measurement.held(url, selected);
    if (!await ready.promise || !same(url)) stop();
  };
  const { active, admit, handoff } = measurement;
  measurement.active = () => matches ? !signal.aborted : active();
  measurement.admit = (url, bytes, doc) => {
    if (!matches) return admit(url, bytes, doc);
    if (!same(url)) stop();
  };
  measurement.handoff = (kind, url, bytes) => {
    if (!matches) return handoff(kind, url, bytes);
    if (kind === 'document') return sent;
    // trial.verify and the per-document fingerprint ledger have already
    // accepted this buffer. Only now can it reach the native response.
    if (kind !== 'script' || !same(url)) return false;
    sent = true;
    session.off('Network.requestWillBeSent', stop);
    return true;
  };
  return measurement;
}
