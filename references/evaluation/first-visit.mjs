// #267. An isolated comparison only. The host has no prior file list.
// The first visit checks source relationships. Replay must reproduce them
// and the actual responses from that visit before delivering any bytes.
import { installMapping } from './mapped-delivery.mjs';

async function firstVisit(mode, start, native, counts, requireScope, styles, tools) {
  const { default: dns } = await import('node:dns/promises');
  const { default: https } = await import('node:https');
  const check = ok => requireScope(ok, 'unverified', 'script');
  const observedOnly = mode === 'observed';
  check((mode === null || observedOnly) && dns.lookup.mock && https.request.mock && native &&
    start === 'https://field-station.example.org/');
  const predictor = tools.predictions(start);
  const trace = counts.firstVisit = { documents: 0, declared: 0, sheets: 0, children: 0 };
  const delivered = counts.handoffs = [];
  let proof, before = predictor.snapshot();
  native.session.on('Network.requestWillBeSent', event => {
    if (event.type !== 'Script') return;
    const request = native.current()?.requests.get(event.request.url);
    if (request?.stack && request.requestId === event.requestId) request.before = before;
  });
  // The native handoff occurs only after the existing response and
  // fingerprint checks. Never learn from a held or rejected response.
  native.session.on('trial-delivery', (type, url) => {
    delivered.push(hash('sha256', url));
    if (type === 'Document') trace.documents++;
    if (type === 'Stylesheet') trace.sheets++;
    if (type !== 'Script') return;
    if (url === proof?.url) {
      trace.children++;
      return;
    }
    trace.declared++;
    predictor.observe(native.current().deliveries.get(url));
    before = predictor.snapshot();
  });
  styles.isolatedSource = (doc, url, missing) => {
    if (url !== proof?.url) return false;
    check(missing && !proof.checked && proof.doc === native.current() &&
      doc.url === start && doc.body === proof.doc.deliveries.get(start));
    proof.checked = true;
    return true;
  };
  return {
    request(url) {
      const doc = native.current();
      const request = doc?.requests.get(url);
      check(doc?.url === start && request?.type === 'Script' && !proof && !doc.deliveries.has(url));
      if (request.reason === 'parser') return;
      const set = request.before;
      check(request.stack && set && !set.ambiguous && set.choices.length > 0 && set.choices.length <= 2);
      // #269. Unresolved calls cannot supply an address. The exact
      // executing call must still pass the independent stack check below.
      if (observedOnly) {
        check(set.calls <= 32);
        counts.unresolvedCalls = set.calls - set.choices.length;
        counts.requestedModule = hash('sha256', url);
      } else check(set.calls === set.choices.length);
      const [first, second] = set.choices;
      check(!second || first.target !== second.target && first.id !== second.id && first.key !== second.key);
      const selected = set.choices.find(choice => choice.target === url);
      const evidence = { url: start, target: url, ...request.stack };
      check(selected && tools.requestMapping(evidence, selected).mapped);
      proof = { doc, url, evidence, selected };
      trace.candidates = set.choices.length;
    },
    async checkSource(url, kind) {
      if (kind === 'document') return;
      // Only this one request can use a browser-verified mapping instead
      // of an original declaration. Do not consume a declaration early.
      if (kind === 'script' && proof?.url === url) return;
      await styles.checkStartup(url, kind);
    },
    verify(url, kind, response) {
      if (kind === 'document') {
        check(trace.documents === 0 ? url === start : trace.documents === 1 && proof?.verified && url !== start);
        return;
      }
      if (kind === 'stylesheet') return;
      check(kind === 'script' && !response.importDigest);
      if (url !== proof?.url) {
        check(!proof && native.current()?.requests.get(url)?.reason === 'parser');
        return;
      }
      check(proof.doc === native.current() && proof.checked && !proof.verified && response.scriptDigest);
      check(tools.mappingReport({ ...proof.evidence, child: response.body }, proof.selected).linked);
      proof.verified = true;
      // Bind the mapping as well as the original disposition and the
      // existing media/body digest. Only the combined digest survives.
      response.scriptDigest = hash('sha256', JSON.stringify([response.scriptDigest, proof.selected]));
    },
    confirm() {
      check(proof?.verified && trace.children === 1);
    },
  };
}

export function firstVisitTrial(insert) {
  installFirstVisit(insert, null);
}

export function observedTrial(insert) {
  installFirstVisit(insert, 'observed');
}

function installFirstVisit(insert, mode) {
  installMapping(insert, firstVisit, mode);
  // Limit this lab to plain same-origin paths, checked declarations and
  // the single mapped insertion. Do not grant a parameter or redirect path.
  insert('interactive', "      requireScope(parsed?.origin === origin, 'origin', resource);",
    "      requireScope(!parsed?.search && ['document', 'script', 'stylesheet'].includes(kind), 'request', resource);");
  insert('interactive', '      if (initial && [301, 302, 307, 308].includes(statusCode)) {',
    "      requireScope(statusCode === 200, 'response', kind);");
  insert('interactive', '      const parts = [];',
    "      if (kind === 'stylesheet') requireScope(headers['content-disposition'] === 'inline', 'response', kind);");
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
