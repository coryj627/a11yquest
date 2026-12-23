// Explain a refused request from the verified source location only. A call's
// spelling cannot prove what an object held at runtime or authorize a file.
export function scriptLoadingOperation(tree, { types, traverse }, code, caller, input, atPoint, page) {
  const matches = [];
  let insertion;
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
      if (method === 'appendChild') insertion = node;
    }
    if (named(target, 'document') && method === 'write') matches.push('documentWrite');
    if (method === 'setAttribute' && types.isStringLiteral(first, { value: 'src' })) matches.push('srcAttribute');
    if (named(target, 'Promise') && method === 'resolve' && args.length === 1 && literal(first)) {
      matches.push('argumentImport');
    }
  });
  if (matches.length !== 1) return { operation: 'unknown' };
  const operation = matches[0];
  if (!insertion) return { operation };

  // Chromium gives the call site, without an element identifier. Resolve only
  // the exact lexical binding, never execute source or read a live element.
  let reason = 'unknown';
  try {
    traverse(tree, {
      CallExpression(path) {
        if (path.node !== insertion) return;
        reason = insertionReason(path, types, page, input);
        path.stop();
      },
    });
  } catch { reason = 'unknown'; }
  return { operation, insertionRule: reason };
}

// All outcomes describe missing evidence. Even the literal case cannot link
// the object created here to the element responsible for this request.
function insertionReason(call, t, page, input) {
  const [argument] = call.node.arguments;
  if (call.node.arguments.length !== 1 || !t.isIdentifier(argument) ||
      call.scope.getBinding('document')) return 'element';
  const binding = call.scope.getBinding(argument.name);
  if (!binding?.path.isVariableDeclarator()) return 'element';
  const writes = binding.constantViolations;
  let creation = binding.path.node.init;
  if (!creation && writes.length === 1 && writes[0].isAssignmentExpression({ operator: '=' })) {
    creation = writes[0].node.right;
  } else if (writes.length) return 'multiple';
  if (!t.isCallExpression(creation) || !t.matchesPattern(creation.callee, 'document.createElement') ||
      creation.arguments.length !== 1 || !t.isStringLiteral(creation.arguments[0], { value: 'script' })) return 'element';

  const sources = [];
  for (const ref of binding.referencePaths) {
    if (ref.node === argument) continue;
    const member = ref.parentPath;
    if (ref.key !== 'object' || !member.isMemberExpression() || member.node.computed) continue;
    const use = member.parentPath;
    if (member.node.property.name === 'src' && member.key === 'left' && use.isAssignmentExpression({ operator: '=' })) {
      sources.push(use.get('right'));
    }
    if (member.node.property.name === 'setAttribute' && member.key === 'callee' && use.isCallExpression() &&
        use.node.arguments.length === 2 && t.isStringLiteral(use.node.arguments[0], { value: 'src' })) {
      sources.push(use.get('arguments.1'));
    }
  }
  if (sources.length > 1) return 'multiple';
  const [source] = sources;
  if (!source || creation.end > source.node.start || source.node.end > call.node.start) return 'source';
  if (source.isIdentifier() && source.scope.getBinding(source.node.name)?.kind === 'param') return 'parameter';
  if (!source.isStringLiteral()) return 'computed';
  // An inserted element resolves its address against the document, unlike import().
  if (URL.parse(source.node.value, page)?.href !== input) return 'address';
  if (binding.referencePaths.length !== 2 || binding.scope !== call.scope || source.scope !== call.scope) return 'shared';
  return 'unlinked';
}
