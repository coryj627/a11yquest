// Explain a refused request from the verified source location only. A call's
// spelling cannot prove what an object held at runtime or authorize a file.
export function scriptLoadingOperation(tree, types, code, caller, input, atPoint) {
  const matches = [];
  const member = node => types.isMemberExpression(node) && !node.computed;
  const named = (node, name) => types.isIdentifier(node, { name });
  const direct = node => types.isCallExpression(node) && types.isImport(node.callee);
  const literal = node => direct(node) && node.arguments.length === 1 &&
    types.isStringLiteral(node.arguments[0]) && URL.parse(node.arguments[0].value, caller.url)?.href === input;
  types.traverseFast(tree, node => {
    if (types.isReturnStatement(node) && atPoint(node) && literal(node.argument)) matches.push('returnImport');
    if (types.isAssignmentExpression(node, { operator: '=' }) && member(node.left) && named(node.left.property, 'src')) {
      // The reported point for a setter is the equals sign. Match only a
      // simple separator on this line, excluding comments and other tokens.
      const end = node.left.loc.end;
      const gap = code.slice(node.left.end, node.right.start);
      if (end.line === caller.line + 1 && /^[ \t]*=[ \t]*$/.test(gap) &&
          end.column + gap.indexOf('=') === caller.column) matches.push('srcAssignment');
    }
    if (!types.isCallExpression(node)) return;
    const { callee, arguments: args } = node;
    const [first] = args;
    if (direct(node) && !types.isStringLiteral(first) &&
        (atPoint(node) || atPoint(first) || (member(first) && atPoint(first.property)))) {
      matches.push('computedImport');
    }
    if (!member(callee) || !atPoint(callee.property)) return;
    const target = callee.object;
    const method = callee.property.name;
    if (member(target) && named(target.object, 'document') &&
        ['head', 'body', 'documentElement'].includes(target.property.name) &&
        ['appendChild', 'append', 'prepend', 'insertBefore', 'replaceChildren', 'replaceChild'].includes(method)) {
      matches.push(method);
    }
    if (named(target, 'document') && method === 'write') matches.push('documentWrite');
    if (method === 'setAttribute' && types.isStringLiteral(first, { value: 'src' })) matches.push('srcAttribute');
    if (named(target, 'Promise') && method === 'resolve' && args.length === 1 && literal(first)) {
      matches.push('argumentImport');
    }
  });
  return matches.length === 1 ? matches[0] : 'unknown';
}
