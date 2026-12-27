// #267. An isolated comparison only. The host has no prior file list.
// The first visit checks source relationships. Replay must reproduce them
// and the actual responses from that visit before delivering any bytes.
import { installMapping } from './mapped-delivery.mjs';

async function firstVisit(mode, start, native, counts, requireScope, styles, tools) {
  const { default: dns } = await import('node:dns/promises');
  const { default: https } = await import('node:https');
  const check = (ok, rule) => {
    if (!ok && rule && !counts.boundary) counts.preloadStop = rule;
    requireScope(ok, 'unverified', 'script');
  };
  const positions = mode === 'positions' || mode === 'budget' || mode === 'selective' || mode === 'guest';
  const bounded = mode === 'inventory' || positions;
  const shared = mode === 'shared' || bounded;
  const group = mode === 'concurrent' || shared;
  const paired = mode === 'paired' || mode === 'synchronized' || group;
  const observedOnly = mode === 'observed' || paired;
  check((mode === null || observedOnly) && dns.lookup.mock && https.request.mock && native &&
    start === 'https://field-station.example.org/');
  const inventory = bounded ? tools.inventory(counts) : undefined;
  const predictor = tools.predictions(start, shared, inventory?.entries);
  const trace = counts.firstVisit = { documents: 0, declared: 0, sheets: 0, children: 0 };
  const delivered = counts.handoffs = [];
  // One proof per address. The observer rejects repeated addresses and
  // native IDs. Only the synthetic concurrency trial can keep more than one.
  const proofs = new Map();
  const unclassified = [];
  let preload, before = predictor.snapshot();
  const complete = () => proofs.size > 0 && trace.children === proofs.size &&
    [...proofs.values()].every(proof => proof.verified);
  native.session.on('Network.requestWillBeSent', event => {
    // Bound the wave at the browser request, before any child can execute.
    // A later response hold can still prove the identity of an earlier request.
    if (event.type !== 'Script' || (group && trace.children)) return;
    const request = native.current()?.requests.get(event.request.url);
    if (request?.stack && request.requestId === event.requestId) request.before = before;
  });
  // Receipt is independent of a handoff. The original observer has
  // already checked the notification on this frame and loader.
  if (paired) native.session.on('Network.responseReceived', event => {
    if (!counts.boundary && preload?.sent && preload.doc === native.current() &&
        event.requestId === preload.request.requestId && event.response.url === preload.url &&
        preload.request.received) counts.preloadReceived = true;
  });
  // The native handoff occurs only after the existing response and
  // fingerprint checks. Never learn from a held or rejected response.
  native.session.on('trial-delivery', (type, url) => {
    delivered.push(hash('sha256', url));
    if (type === 'Document') trace.documents++;
    if (type === 'Stylesheet') trace.sheets++;
    if (type !== 'Script') return;
    if (proofs.has(url)) {
      counts.moduleStage = 'handoff';
      trace.children++;
      if (shared && proofs.get(url).selected.callSite !== undefined) trace.shared = (trace.shared ?? 0) + 1;
      return;
    }
    if (url === preload?.url) {
      preload.sent = true;
      counts.pairedStage = 'handoff';
    }
    trace.declared++;
    const classified = predictor.observe(native.current().deliveries.get(url));
    if (shared && !classified) unclassified.push(url);
    before = predictor.snapshot();
  });
  styles.isolatedSource = (doc, url, missing) => {
    const proof = proofs.get(url);
    if (!proof) return false;
    check(missing && !proof.checked && proof.doc === native.current() &&
      doc.url === start && doc.body === proof.doc.deliveries.get(start));
    proof.checked = true;
    counts.moduleStage = 'source';
    return true;
  };
  return {
    finishInventory: inventory?.finish,
    cancelInventory: inventory?.cancel,
    async prepare(url, bytes, signal) {
      const doc = native.current();
      check(inventory && doc?.url === start && !proofs.size &&
        ['parser', 'preload'].includes(doc.requests.get(url)?.reason));
      await inventory.prepare(bytes, signal);
      signal.throwIfAborted();
      check(doc === native.current() && !proofs.size);
    },
    request(url, observer) {
      const doc = native.current();
      const request = doc?.requests.get(url);
      if (!counts.boundary && proofs.size && !group) {
        counts.additionalScript = request?.reason === 'parser' ? 'parser' : 'other';
      }
      check(doc?.url === start && request?.type === 'Script' && !doc.deliveries.has(url) && !proofs.has(url));
      if (proofs.size) check(group && !request.reason && proofs.size < 6);
      if (request.reason === 'parser') return;
      if (paired && request.reason === 'preload') {
        check(!preload, 'secondPreload');
        check(!request.stack, 'unexpectedStack');
        preload = { doc, url, request };
        return;
      }
      // Report only the evidence already available at this native hold.
      // An absent attribution is never evidence of a dynamic insertion.
      counts.moduleStage = 'request';
      const origin = observer.explain(url);
      counts.moduleOrigin = origin;
      counts.moduleStack = !!request.stack;
      if (paired) check(preload?.verified && preload.sent, 'beforeHandoff');
      const set = request.before;
      if (group) counts.mappingStage = !request.stack ? 'stack' : set ? 'prediction' : 'afterHandoff';
      if (paired && set) counts.candidateCount = set.choices.length;
      check(request.stack && set && !set.ambiguous &&
        set.choices.length > 0 && set.choices.length <= (positions ? 12 : group ? 6 : 2));
      if (group) {
        // No second wave or new evidence from another child. Every call
        // must still refer to the same original startup snapshot.
        check(preload.doc === doc && preload.request.received && set === before && origin === 'externalScript');
        check(!preload.declarations.some(raw => matchesScriptAddress(raw, start, url)));
      }
      // #269. Unresolved calls cannot supply an address. The exact
      // executing call must still pass the independent stack check below.
      if (observedOnly) {
        check(set.calls <= 32);
        counts.unresolvedCalls = set.calls - set.choices.length;
        counts.requestedModule = hash('sha256', url);
      } else check(set.calls === set.choices.length);
      let choices;
      if (positions) {
        const { groups } = positionGroups(set.choices);
        check(groups);
        choices = groups.get(url) ?? [];
      } else {
        for (const field of ['target', 'id', 'key']) {
          check(new Set(set.choices.map(choice => choice[field])).size === set.choices.length);
        }
        choices = set.choices.filter(c => c.target === url);
      }
      counts.moduleStage = 'caller';
      const evidence = { url: start, target: url, ...request.stack };
      const results = choices.map(choice => tools.requestMapping(evidence, choice, shared));
      if (paired) counts.mappingStage = choices.length === 2 ? 'position' : results[0]?.stage ?? 'address';
      const matches = choices.filter((_, i) => results[i].mapped);
      check(matches.length === 1);
      const [selected] = matches;
      // An unsupported registration can hide a competing key. Only the
      // separately verified loader may fall outside the module inventory.
      if (shared) {
        // Each handoff already required a unique request and a declared
        // address. Do not infer a complete inventory from a partial page.
        counts.mappingStage = 'ownership';
        check(preload.startup === trace.declared && unclassified.length === 1 &&
          unclassified[0] === evidence.frames[0].url);
        counts.mappingStage = 'mapped';
      }
      proofs.set(url, { doc, request, evidence, selected });
      counts.moduleStage = 'mapped';
      trace.candidates = set.choices.length;
      if (mode === 'synchronized') return selected;
      if (positions && choices.length === 2) {
        trace.resolved = (trace.resolved ?? 0) + 1;
        return selected;
      }
    },
    async checkSource(url, kind) {
      if (kind === 'document') return;
      // Only this request's proof can replace an original declaration.
      if (kind === 'script' && proofs.has(url)) return;
      const hints = await styles.checkStartup(url, kind);
      if (!paired || kind !== 'script') return;
      // A parser request cannot stand in for the reviewed preload. Count
      // normalized aliases as conflicts but accept only literal root paths.
      const matches = raw => matchesScriptAddress(raw, start, url);
      const hintsHere = hints.preloads.filter(matches);
      if (preload?.url !== url) {
        check(!hintsHere.length, 'missingAttribution');
        return;
      }
      const path = new URL(url).pathname;
      const tags = hints.declarations.filter(matches);
      check(preload.doc === native.current() && !preload.checked && !proofs.size, 'document');
      check(hints.preloads.length === 1, 'hintCount');
      check(hintsHere[0] === path && hints.classic.includes(path), 'hint');
      check(tags.length === 1, 'tagCount');
      check(tags[0] === path && hints.scripts.includes(path) && hints.classicTags.includes(path), 'tag');
      if (group) preload.declarations = [...hints.declarations, ...hints.preloads];
      if (shared) preload.startup = hints.scripts.length;
      preload.checked = true;
      counts.pairedStage = 'declared';
    },
    verify(url, kind, response) {
      if (kind === 'document') {
        check(trace.documents === 0 ? url === start : trace.documents === 1 && complete() && url !== start);
        return;
      }
      if (kind === 'stylesheet') return;
      check(kind === 'script' && !response.importDigest);
      if (url === preload?.url) {
        check(response.scriptDigest, 'response');
        check(!proofs.size && preload.checked && !preload.verified &&
          preload.doc === native.current() && preload.request === preload.doc.requests.get(url) &&
          preload.request.reason === 'preload', 'identity');
        response.scriptDigest = hash('sha256', 'preload\n' + response.scriptDigest);
        preload.verified = true;
        counts.pairedStage = 'source';
        return;
      }
      const proof = proofs.get(url);
      if (!proof) {
        check(!proofs.size && native.current()?.requests.get(url)?.reason === 'parser');
        return;
      }
      check(proof.doc === native.current() && proof.doc.requests.get(url) === proof.request &&
        proof.checked && !proof.verified && response.scriptDigest);
      counts.moduleStage = 'registration';
      check(tools.mappingReport({ ...proof.evidence, child: response.body }, proof.selected, shared).linked);
      proof.verified = true;
      counts.moduleStage = 'registered';
      // Bind the mapping as well as the original disposition and the
      // existing media/body digest. Only the combined digest survives.
      response.scriptDigest = hash('sha256', JSON.stringify([response.scriptDigest, proof.selected]));
    },
    confirm() {
      if (paired) check(preload?.verified && preload.sent, 'unconfirmed');
      check(complete());
    },
  };
}

export function firstVisitTrial(insert) {
  installFirstVisit(insert, null);
}

export function observedTrial(insert) {
  installFirstVisit(insert, 'observed');
}

// #273. Only generated copies in the synthetic lab can opt into this case.
export function pairedTrial(insert) {
  installPaired(insert, 'paired');
}

// #311. Preserve the single-file proof with literal media fingerprints.
export function synchronizedTrial(insert) {
  installGroup(insert, 'synchronized');
}

// #279. This mode exists only inside the simulated first-visit comparison.
// Preserve the literal media type too, including case, for every script.
export function concurrentTrial(insert) {
  installGroup(insert, 'concurrent');
}

// #283. Only the disconnected comparison opts into shared registrations.
export function sharedTrial(insert) {
  installGroup(insert, 'shared');
}

export function inventoryTrial(insert) {
  installInventory(insert, 'inventory');
}

// #289. Share the exact pair rules between the disconnected delivery
// experiment and post-shutdown analysis of the frozen prediction set.
export function positionGroups(choices) {
  const groups = Map.groupBy(choices, c => c.target);
  if (groups.size > 7) return { rule: 'addresses' };
  const ids = new Set(), keys = new Set();
  for (const group of groups.values()) {
    const [a, b] = group;
    if (group.length > 2) return { rule: 'multiplicity' };
    if (ids.has(a.id) || group.some(c => keys.has(c.key))) return { rule: 'reuse' };
    if (b) {
      if (a.id !== b.id) return { rule: 'child' };
      if (a.caller !== b.caller || a.table !== a.caller || b.table !== b.caller) return { rule: 'sources' };
      if (!group.every(c => Number.isSafeInteger(c.callSite) && Number.isSafeInteger(c.loadSite)) ||
          a.callSite === b.callSite || (a.key === b.key) !== (a.loadSite === b.loadSite)) return { rule: 'offsets' };
      keys.add(b.key);
    }
    ids.add(a.id);
    keys.add(a.key);
  }
  return { groups };
}

export function positionTrial(insert) {
  installPositions(insert, 'positions');
}

// #293. Keep all position and replay checks. The larger byte allowance
// belongs only to this copy with simulated DNS and HTTPS.
export function budgetTrial(insert) {
  installPositions(insert, 'budget');
}

// #297. Only change scope discovery in the isolated large-file worker.
export function selectiveTrial(insert, reuse = false) {
  installPositions(insert, reuse === true ? 'guest' : 'selective');
}

function installPositions(insert, mode) {
  installInventory(insert, mode);
  insert('interactive', 'async function firstVisit(mode, start, native, counts, requireScope, styles, tools) {',
    positionGroups.toString());
  // A response fingerprint cannot check a new call site before the read.
  // Bind a second digest in the same per-document ledger for each pair.
  insert('script-media', '    request(url, resourceProgress) {', [
    '    position(url, selected) {',
    '      if (!selected) return;',
    "      const key = hash('sha256', 'position\\n' + url);",
    "      const value = hash('sha256', JSON.stringify(selected));",
    "      check(current && !current.sealed && !Object.hasOwn(current.files, key), 'position');",
    "      if (expected) check(current.reviewed?.[key] === value, 'position');",
    '      current.files[key] = value;',
    '    },',
  ].join('\n'));
  insert('interactive', "      if (kind === 'script') trial.request(target.href, initiators);",
    "      if (kind === 'script') scripts.position(target.href, trial.request(target.href, initiators));", '');
}

function installInventory(insert, mode) {
  installGroup(insert, mode);
  prepareStartup(insert);
}

export function prepareStartup(insert, observer = 'trial') {
  // Read only verified startup responses, after fingerprint checks and
  // before handoff. The loader, browser frames and children retain 64 KiB.
  insert('interactive', '/* scripts */      if (verifyScript) verifyScript(response);', [
    '/* scripts */      if (verifyScript) verifyScript(response);',
    "      if (kind === 'script' && response.body.length > 65536) {",
    '        await ' + observer + '.prepare(target.href, response.body, stopped);',
    '        stopped.throwIfAborted();',
    "/* settle */        requireScope(!evaluation?.waiting, 'evaluationDelivery', kind);",
    '      }',
  ].join('\n'), '');
}

function installGroup(insert, mode) {
  installPaired(insert, mode);
  insert('script-media', "        let value = hash('sha256', type + '\\n' + hash('sha256', response.body));",
    "        let value = hash('sha256', response.headers['content-type'] + '\\n' + hash('sha256', response.body));", '');
}

function installPaired(insert, mode) {
  installFirstVisit(insert, mode);
  // Reuse the offline template and the existing complete hint inventory.
  // A modulepreload or multi-token rel alone is not a classic script hint.
  insert('static-styles', '/* dependency */      if (declarations.length || preloads.length) return { styles, scripts, declarations, preloads };', [
    '      const classic = Array.from(template.content.querySelectorAll(',
    '        \'link[rel="preload" i][as="script" i][href]\'))',
    '        .filter(el => el instanceof HTMLLinkElement && !el.closest(\'noscript\'))',
    "        .map(el => el.getAttribute('href'));",
    "      const classicTags = Array.from(template.content.querySelectorAll('script[src]:not([type])'))",
    "        .filter(el => el instanceof HTMLScriptElement && !el.closest('noscript'))",
    "        .map(el => el.getAttribute('src'));",
    '      if (declarations.length || preloads.length) return { styles, scripts, declarations, preloads, classic, classicTags };',
  ].join('\n'), '');
  insert('static-styles', '/* scriptFile */    return addresses(links.styles);',
    '    Object.assign(document.scriptHints, { classic: links.classic, classicTags: links.classicTags });');
}

function installFirstVisit(insert, mode) {
  installMapping(insert, firstVisit, mode);
  insert('interactive', "      if (kind === 'script') trial.request(target.href);",
    "      if (kind === 'script') trial.request(target.href, initiators);", '');
  // Limit this lab to plain same-origin paths, checked declarations and
  // mapped insertions. Do not grant a parameter or redirect path.
  insert('interactive', "      requireScope(parsed?.origin === origin, 'origin', resource);",
    "      requireScope(!parsed?.search && ['document', 'script', 'stylesheet'].includes(kind), 'request', resource);");
  insert('interactive', '      if (initial && [301, 302, 307, 308].includes(statusCode)) {',
    "      requireScope(statusCode === 200, 'response', kind);");
  // #271. The original comparison accepts literal lowercase inline only.
  // The observed-call trial reuses the existing inlineFileProblem decision
  // above this point, including its single matching filename restriction.
  // Require a checked disposition so every sheet enters the replay ledger.
  const required = mode !== null ? 'inline' : "headers['content-disposition'] === 'inline'";
  insert('interactive', '      const parts = [];', [
    "      if (kind === 'stylesheet') {",
    "        requireScope(" + required + ", 'response', kind);",
    "        if (headers['content-disposition'].includes(';')) counts.namedSheets = (counts.namedSheets ?? 0) + 1;",
    "      }",
  ].join('\n'));
  if (mode !== null) {
    // Named responses already pin the exact field. Bind the literal spelling
    // of bare inline too, including case, in this disposable copy.
    insert('inline-styles', "          inline ? 'inline:' + digest : digest;",
      "          inline ? 'inline:' + hash('sha256', digest + '\\n' + disposition) : digest;", '');
  }
  insert('interactive', '      response ??= await read(target, kind, false, resourceProgress);',
    '      await trial.checkSource(target.href, kind);');
  insert('static-styles', '    document(url, body) {', [
    '    async checkStartup(input, kind) {',
    '      const doc = current;',
    '      check(doc && !doc.sealed);',
    '      doc.links ??= declaredStyles(page, doc, signal);',
    '      const links = await doc.links;',
    '      signal.throwIfAborted();',
    "      check(doc === current && !doc.sealed && (kind === 'script' ? doc.scripts : links).has(input));",
    '      return doc.scriptHints;',
    '    },',
  ].join('\n'));
  // Plain startup scripts must pass the same original-document check as
  // those with inline disposition. Dynamic children still require inline.
  insert('interactive', '      trial.verify(target.href, kind, response);',
    "      if (kind === 'script' && !response.scriptDigest) await styles.declaredScript(target.href);");
  // A script-only receipt cannot catch a changed inline bootstrap. Use a
  // domain-separated document key in the disposable per-page ledger.
  insert('interactive', "/* scripts */      if (kind === 'document') scripts.document();",
    "      if (kind === 'document') scripts.document(target.href, response);", '');
  insert('script-media', '    document() {', '    document(url, response) {', '');
  insert('script-media', '      pins.push(null);', [
    "      const key = hash('sha256', 'document\\n' + url);",
    "      const value = hash('sha256', JSON.stringify([response.headers, hash('sha256', response.body)]));",
    "      if (expected) check(current.reviewed?.[key] === value, 'response');",
    '      current.files[key] = value;',
    '      current.pinned = true;',
  ].join('\n'));
}

// Separate author-only diagnostic. Require the original response and
// Chromium's native hold. Build the inert inventory before releasing the
// document. Never read a script, navigate again or create a replay here.
export function stopAtFirstScript(insert) {
  insert('interactive', "    requireScope(++attempts <= 64, 'limit', kind);",
    "    requireScope(kind === 'stylesheet' || (initial && kind === 'document'), 'request', kind);");
  insert('static-styles', "import { diagnoseScriptSource } from './script-source-diagnostic.mjs';",
    "import { diagnoseScriptSource, matchesScriptAddress } from './script-source-diagnostic.mjs';", '');
  insert('interactive', '/* inline */      if (kind === \'document\') css.document();',
    "      if (kind === 'document') await styles.prepareHints();");
  insert('static-styles', '    document(url, body) {', [
    '    prepareHints() { return current.links ??= declaredStyles(page, current, signal); },',
    '    startupHint(input) {',
    '      const doc = current;',
    "      if (!doc?.scriptHints || doc.sealed) return { source: 'unknown' };",
    '      const matches = raw => matchesScriptAddress(raw, doc.url, input);',
    "      return { source: doc.scripts.has(input) ? 'declared' : diagnoseScriptSource(doc, doc, input),",
    '        tags: doc.scriptHints.declarations.filter(matches).length,',
    '        preloads: doc.scriptHints.preloads.filter(matches).length };',
    '    },',
  ].join('\n'));
  insert('interactive', "      if (kind === 'script') trial.request(target.href, initiators);", [
    "      if (kind === 'script') {",
    '        counts.startupHint ??= { initiator: initiators.explain(target.href), ...styles.startupHint(target.href) };',
    "        requireScope(false, 'unverified', kind);",
    '      }',
  ].join('\n'), '');
}
