// #307. Only the simulated paired guest may opt in. The host can end the
// comparison, never supply a response, change a proof or release a route.
import { hash } from 'node:crypto';
import { pairedTrial } from './first-visit.mjs';
import { observeLoad, watchLoad } from './load-observation.mjs';

export function startupTrial(insert, bounded) {
  pairedTrial(insert);
  observeLoad(insert);
  if (!bounded) return;
  insert('interactive', '  const measurement = {};', [
    "  requireScope(counts.boundBrowser === true, 'unverified', 'script');",
    "  const measurement = { stop: () => outside('unverified', 'script') };",
  ].join('\n'), '');
  insert('interactive', "  requireScope(!!measurement.prepare, 'unverified', 'script');",
    "  requireScope(!!measurement.admit, 'unverified', 'script');");
  guardStartup(insert);
  // Require the existing one-file proof and native hold too. Keep the
  // unconditional independent refusal before DNS in stopBeforeDynamic.
  insert('interactive', "      if (kind === 'script' && counts.moduleStage === 'mapped') return;",
    "      if (kind === 'script' && counts.moduleStage === 'mapped') return measurement.held(target.href);", '');
}

export function guardStartup(insert, delivery = false) {
  // No new lookup or connection after the first dynamic request.
  for (const mark of ["    requireScope(++attempts <= 64, 'limit', kind);",
    '    return documentBytes(url, addresses[0], stopped, counts, async response => {']) {
    const allow = delivery ? 'measurement.allowed(kind, url.href)' : '!measurement.frozen';
    insert('interactive', mark, "    requireScope(" + allow + ", 'unverified', kind);");
  }
  // The guard has checked the inert declaration, native identity, response
  // and fingerprint. Record bytes just before entering the worker queue.
  insert('interactive', "      if (kind === 'script' && response.body.length > 65536) {",
    "      if (kind === 'script') measurement.admit(target.href, response.body, initiators.native.current());");
  insert('interactive', '      initiators.delivering(target.href, response.body);',
    "      requireScope(measurement.handoff(kind, target.href, response.body), 'unverified', kind);");
  // Recheck the deadline after synchronous prediction, immediately
  // before the native response can be sent.
  insert('interactive', '  const ids = await nativeResponses(',
    '  initiators.native.active = () => measurement.active();');
  insert('interactive', 'nativeResponses({ session, current, stylesheets, atCutoff }',
    'nativeResponses({ session, current, stylesheets, atCutoff, active }', '');
  insert('interactive', '        record.sent = true;',
    "        if (!active()) throw Error('Startup stopped');");
}

export function watchSynchronized(t) {
  return watchLoad(t, synchronize);
}

export function synchronize(measurement, signal, evaluate, verified, enqueue) {
  const windowMs = 250;
  const sources = new Map();
  const report = {};
  let first, began, timer, binding, predicted;
  function end(outcome) {
    if (signal.aborted || report.outcome) return false;
    if (first) {
      // Sample after the last identity check. A late callback can only
      // refuse, even if current() began within the window.
      const elapsed = performance.now() - began;
      report.us = Math.ceil(elapsed * 1000);
      if (outcome === 'verified' && elapsed >= windowMs) outcome = 'expired';
    }
    report.outcome = outcome;
    if (outcome === 'verified' && verified) {
      verified(finish(), url => url === first.target && first.request.held && unchanged());
    } else measurement.stop();
    return false;
  }
  function current() {
    if (signal.aborted || report.outcome) return false;
    if (performance.now() - began >= windowMs) return end('expired');
    return unchanged() || end('changed');
  }
  function unchanged() {
    const { doc, page, observer, target, request } = first;
    return doc === observer.native.current() && page === first.styles.trialDocument() &&
      doc.frame === first.frame && doc.loader === first.loaderId && !page.sealed &&
      doc.requests.size === first.size && doc.requests.get(target) === request &&
      request.requestId === first.id && request.stack === first.stack && request.before === first.before &&
      !request.received && !doc.deliveries.has(target);
  }
  function matches(source, bytes) {
    const { doc, url, request, id, digest } = source;
    return doc.requests.get(url) === request && request.requestId === id &&
      request.reason === source.reason && request.held && bytes === source.bytes && hash('sha256', bytes) === digest;
  }

  measurement.active = () => !signal.aborted && (!first || current());
  measurement.admit = (url, bytes, doc) => {
    const request = doc?.requests.get(url);
    if (first || sources.has(url) || !request?.held || !['parser', 'preload'].includes(request.reason)) {
      return end('source');
    }
    sources.set(url, { doc, url, request, id: request.requestId, reason: request.reason,
      bytes, digest: hash('sha256', bytes) });
  };
  measurement.handoff = (kind, url, bytes) => {
    if (!measurement.active()) return false;
    if (kind !== 'script') return !first;
    const source = sources.get(url);
    if (!source || source.sent || !matches(source, bytes)) return end('changed');
    source.sent = true;
    return true;
  };
  measurement.held = (target, selected) => {
    if (binding || !first || first.target !== target || !first.request.held) return end('identity');
    predicted = selected;
    binding = true;
    check();
  };
  function check() {
    if (!current() || !binding) return;
    for (const source of sources.values()) if (!source.sent || !source.request.received) return;
    for (const source of sources.values()) {
      if (!matches(source, first.doc.deliveries.get(source.url))) return end('changed');
    }
    // Recheck the entire registration set. The caller and its browser
    // positions still come exclusively from the original request.
    const { inventory, result, selected } = evaluate(first);
    if (verified && result.stage === 'mapped') {
      // No later input may supply or replace the original prediction.
      const { isDeepStrictEqual } = process.getBuiltinModule('node:util');
      if (!selected || !isDeepStrictEqual(predicted, selected) ||
          !first.set.choices.some(c => isDeepStrictEqual(c, selected))) return end('prediction');
    }
    if (!current()) return;
    Object.assign(report, { inventory, ...result });
    end(result.stage === 'mapped' ? 'verified' : result.stage);
  }
  // #323. Only a fully mapped initial sample can accept predicted
  // siblings. Extend the exact request count one checked event at a
  // time. Never restart the clock or admit another startup buffer.
  function additional(event) {
    if (!report.queued || binding || first.doc.requests.size !== first.size + 1 ||
        !enqueue(event)) return end('newRequest');
    first.size++;
    report.queued++;
    current();
  }
  const failed = () => end('failed');
  function finish() {
    clearTimeout(timer);
    if (first) {
      const { session } = first.observer.native;
      session.off('Network.requestWillBeSent', additional);
      session.off('Network.loadingFailed', failed);
      session.off('Network.responseReceived', check);
      report.us ??= Math.ceil((performance.now() - began) * 1000);
    }
    report.bound = binding === true;
    report.outcome ??= 'cancelled';
    return report;
  }
  return {
    begin(snapshot, initial, start) {
      if (first) return end('newRequest');
      // Preserve the screened sample even if the observer loses its
      // document before shutdown. No native hold is inferred here.
      report.initial = initial;
      const { inventory } = initial;
      began = start;
      measurement.frozen = true;
      const { doc, page, observer, request, target, set } = snapshot;
      first = { ...snapshot, frame: doc.frame, loaderId: doc.loader, size: doc.requests.size,
        id: request.requestId, stack: request.stack, before: request.before };
      report.admitted = sources.size;
      report.outstanding = Array.from(sources.values()).filter(s => !s.request.received).length;
      if (!page) return end('document');
      if (!current()) return;
      if (inventory.tags !== sources.size || page.scripts?.size !== 0 || !page.usedScripts ||
          [...doc.requests].some(([url, item]) => item !== request && !item.received && !sources.has(url)) ||
          page.usedScripts.size !== sources.size || [...sources.values()].some(source =>
            source.doc !== doc || !page.usedScripts.has(source.url) || !matches(source, source.bytes))) {
        return end('unadmitted');
      }
      if (inventory.stop && inventory.stop !== 'startup') return end(inventory.stop);
      if (!request.stack || !request.before || !set?.choices.some(choice => choice.target === target) ||
          observer.explain(target) !== 'externalScript') return end('source');
      // No group can form later if startup was incomplete at the cutoff.
      if (enqueue && report.outstanding === 0 && initial.stage === 'mapped' &&
          initial.exact === 1 && inventory.confirmed === sources.size) report.queued = 1;
      const { session } = observer.native;
      session.on('Network.requestWillBeSent', additional);
      session.on('Network.loadingFailed', failed);
      session.on('Network.responseReceived', check);
      timer = setTimeout(() => end('expired'), Math.ceil(windowMs - (performance.now() - began)));
    },
    finish,
  };
}
