// Only for detecting ambiguity and explaining refusals. A normalized match
// cannot replace the exact address check on a declared script.
export function matchesScriptAddress(raw, base, input) {
  if (!raw) return false;
  const url = URL.parse(raw, base);
  if (!url) return false;
  url.hash = '';
  return url.href === input;
}

export function diagnoseScriptSource(doc, current, input) {
  if (doc !== current) return 'documentChanged';
  if (doc.sealed) return 'sealedDuringCheck';
  if (doc.usedScripts?.has(input)) return 'consumed';
  const matches = raw => matchesScriptAddress(raw, doc.url, input);
  const { scripts, declarations, preloads } = doc.scriptHints;
  if (scripts.some(matches)) return 'addressSpelling';
  if (declarations.some(matches)) return 'ineligible';
  if (preloads.some(matches)) return 'preload';
  return 'missing';
}
