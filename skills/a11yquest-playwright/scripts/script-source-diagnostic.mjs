// Explain a refusal only. Parsing a spelling rejected by the exact address
// checks can help explain the mismatch, but can never authorize execution.
export function diagnoseScriptSource(doc, current, input) {
  if (doc !== current) return 'documentChanged';
  if (doc.sealed) return 'sealedDuringCheck';
  if (doc.usedScripts?.has(input)) return 'consumed';
  const matches = raw => {
    if (!raw) return false;
    const url = URL.parse(raw, doc.url);
    if (!url) return false;
    url.hash = '';
    return url.href === input;
  };
  const { scripts, declarations, preloads } = doc.scriptHints;
  if (scripts.some(matches)) return 'addressSpelling';
  if (declarations.some(matches)) return 'ineligible';
  if (preloads.some(matches)) return 'preload';
  return 'missing';
}
