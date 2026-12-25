// #255. Diagnostic comparison only. Never start an inventory parse, consume
// an entry, wait for a browser report or supply a result to the guest.
import { diagnoseScriptSource, matchesScriptAddress } from '../../skills/a11yquest-playwright/scripts/script-source-diagnostic.mjs';
import { directImport } from '../../skills/a11yquest-playwright/scripts/direct-import.mjs';

function declaration(doc, input) {
  if (!doc.scriptHints) return 'unparsed';
  const matches = raw => matchesScriptAddress(raw, doc.url, input);
  const { declarations, preloads } = doc.scriptHints;
  if (declarations.filter(matches).length + preloads.filter(matches).length > 1) return 'ambiguous';
  if (doc.scripts.has(input)) return 'declared';
  return diagnoseScriptSource(doc, doc, input);
}

// An eligible spelling and the first request's initiator are independent
// facts. Neither identifies every consumer of a shared network request.
export function originEvidence(doc, observer, input) {
  return captureOrigin(doc, observer, input)();
}

// Freeze the source and call position at the stop. The six-request
// diagnostic can run the bounded parser after the guest closes.
export function captureOrigin(doc, observer, input) {
  const native = observer?.native?.current() ?? observer?.trialDocument?.();
  if (!doc?.body || doc.sealed || !native || native.url !== doc.url ||
      native.deliveries.get(doc.url) !== doc.body || !native.requests.get(doc.url)?.received ||
      native.deliveries.has(input)) return () => ({ declaration: 'unknown', initiator: 'unknown' });
  const source = declaration(doc, input);
  const initiator = observer.explain(input);
  const evidence = { declaration: source, initiator };
  if (source !== 'missing' || initiator !== 'externalScript') return () => evidence;
  // Reuse the existing bounded parser on the parent already received by
  // Chromium. Its diagnostic callback must never be set on the live document.
  const { url, body, scripts, usedScripts, scriptHints } = doc;
  const copy = { url, body, scripts: new Set(scripts), usedScripts: new Set(usedScripts), scriptHints };
  const caller = observer.importCaller(doc, input);
  return () => {
    const proof = directImport(copy, input, caller);
    if (proof.digest) return { ...evidence, operation: 'literalImport' };
    if (!copy.explainImport) return evidence;
    try { return { ...evidence, ...copy.explainImport() }; }
    catch { return evidence; }
  };
}

// Add hooks only to the disposable author. The ordinary generator strips
// each author-only line, including when an approved ZIP needs the parser.
export function originTrial(insert) {
  insert('static-styles', '    document(url, body) {', '/* author */    trialDocument: () => current,');
  insert('script-initiator', '    delivering(url, body) {', '/* author */    trialDocument: () => doc,');
  insert('interactive', '      response ??= await read(target, kind, false, resourceProgress);',
    "/* author */      if (kind === 'script') process.emit('trial-origin', target.href, resourceProgress, () => styles.trialDocument(), initiators);");
  insert('interactive', '    return documentBytes(url, addresses[0], stopped, counts, async response => {',
    "/* author */    resourceProgress?.sample?.('connect');");
  insert('script-media', '/* author */          const [entry] = doc.pending;',
    "/* author */          for (const item of doc.pending) item.progress?.sample?.('pending');");
}

// Keep each request separate, including overlapping checks for a single
// address. Later notifications cannot repair an earlier unknown reading.
export function watchOrigins(t, select, fixture) {
  const records = [];
  function watch(input, progress, current, observer) {
    if (!select(input)) return;
    const doc = current();
    const samples = {};
    records.push(samples);
    progress.sample = stage => {
      if (!['lookup', 'connection', 'dispatch', 'waiting', 'unknown'].includes(progress.stage) ||
          Object.hasOwn(samples, stage)) return;
      try { samples[stage] = originEvidence(doc === current() ? doc : undefined, observer, input); }
      catch { samples[stage] = { declaration: 'unknown', initiator: 'unknown' }; }
    };
    progress.sample('route');
    fixture?.(input, () => progress.sample('held'));
  }
  process.on('trial-origin', watch);
  t.after(() => process.off('trial-origin', watch));
  return records;
}
