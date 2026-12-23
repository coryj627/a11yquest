import { hash } from 'node:crypto';
import { createRequire } from 'node:module';
import { matchesScriptAddress } from './script-source-diagnostic.mjs';
import { scriptLoadingOperation } from './script-loading-operation.mjs';

/* author */const importParser = createRequire(new URL('../../../references/ilts-04/package.json', import.meta.url));

// The Chromium stack alone can look identical for import() and DOM insertion.
// Parse the already delivered bytes, never execute them or fetch a dependency.
export function directImport(doc, input, caller) {
  if (!caller) return { rule: 'caller' };
  const { url, body, line, column } = caller;
  const matches = raw => matchesScriptAddress(raw, doc.url, url);
  if ((!doc.scripts.has(url) && !doc.usedScripts?.has(url)) ||
      doc.scriptHints.declarations.filter(matches).length !== 1 || doc.scriptHints.preloads.some(matches)) {
    return { rule: 'parent' };
  }
  if (body.length > 65536) return { rule: 'size' };
  try {
    const code = new TextDecoder('utf-8', { fatal: true }).decode(body);
    const { babelParse, types } = importParser('playwright/lib/transform/babelBundle');
    const tree = babelParse(code, 'guest.js', true);
    let literal, calls = 0, computed = false;
    const atPoint = node => node?.loc?.start.line === line + 1 && node.loc.start.column === column;
    types.traverseFast(tree, node => {
      // Chromium can point at the await keyword for an immediately awaited import.
      const call = node.type === 'AwaitExpression' ? node.argument : node;
      if (call.type !== 'CallExpression' || call.callee.type !== 'Import') return;
      // A variable can be reported at the argument itself. This explains a
      // refusal only. Never accept a literal using the argument's position.
      const [argument] = call.arguments;
      if (argument?.type !== 'StringLiteral' && atPoint(argument)) computed = true;
      if (!atPoint(node)) return;
      calls++;
      if (call.arguments.length === 1 && argument.type === 'StringLiteral') literal = argument;
    });
/* author */    // Keep the already parsed source available only for the synchronous refusal explanation.
/* author */    doc.explainImport = () => scriptLoadingOperation(tree, importParser('playwright/lib/transform/babelBundle'),
/* author */      code, caller, input, atPoint, doc.url);
    if (computed) return { rule: 'computed' };
    if (calls !== 1) return { rule: 'position' };
    if (!literal) return { rule: 'computed' };
    const path = literal.value;
    const raw = code.slice(literal.start, literal.end);
    // Reject escaped or normalized spellings, import-map substitutions and
    // bare specifiers. The host already checked the requested public address.
    if (raw.slice(1, -1) !== path || !/^(?:\.\/|\/(?!\/)|https:\/\/)/.test(path) ||
        /[\s\\%?#]/.test(path) || /(?:^|\/)\.{1,2}\//.test(path.replace(/^\.\//, '')) ||
        (path.startsWith('https://') && path !== input) ||
        URL.parse(path, url)?.href !== input || new URL(input).origin !== new URL(doc.url).origin) return { rule: 'address' };
    return { digest: hash('sha256', JSON.stringify([doc.url, hash('sha256', doc.body),
      url, hash('sha256', body), line, column, input])) };
  } catch {
    return { rule: 'unavailable' };
  }
}
