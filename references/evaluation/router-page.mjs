// #245. Only the disposable owner-build experiment embeds these helpers.
// Observe the current document in a separate JS world. No request log,
// learned routes, guest state from another visit or network access here.
export async function routerPage(session, frame, source, components = false) {
  function inspect(components) {
    return new Promise(resolve => {
      // The host also bounds the whole inspection. Release browser-side
      // callbacks even when this observer is used on its own.
      let frame, observer;
      const timer = setTimeout(() => finish(null), 1000);
      function finish(value) {
        clearTimeout(timer);
        if (frame !== undefined) cancelAnimationFrame(frame);
        observer?.disconnect();
        resolve(value);
      }
      function observe() {
        const state = history.state?.__PRIVATE_NEXTJS_INTERNALS_TREE;
        if (!state) {
          frame = requestAnimationFrame(observe);
          return;
        }
        const links = [...document.querySelectorAll('a[href^="/"]')];
        if (!links.length || links.length > 256) return finish(null);
        observer = new IntersectionObserver(entries => {
          if (entries.length !== links.length) return finish(null);
          let scripts;
          if (components) {
            scripts = [...document.scripts].filter(s => !s.src && s.textContent.startsWith('self.__next_f.push('))
              .map(s => s.textContent);
            if (scripts.length > 16 || scripts.some(s => s.length > 65536)) return finish(null);
          }
          finish({
            ...(components && { scripts }),
            source: location.href,
            links: entries.filter(entry => entry.isIntersecting && entry.intersectionRatio > 0)
              .map(entry => entry.target.href),
            tree: state.tree,
          });
        }, { rootMargin: '200px' });
        for (const link of links) observer.observe(link);
      }
      observe();
    });
  }
  const { executionContextId } = await session.send('Page.createIsolatedWorld', { frameId: frame });
  const { result, exceptionDetails } = await session.send('Runtime.callFunctionOn', {
    executionContextId, functionDeclaration: inspect.toString(), arguments: [{ value: components }],
    awaitPromise: true, returnByValue: true,
  });
  if (exceptionDetails || result?.value?.source !== source) throw Error('Missing page evidence');
  return result.value;
}

// Only the simple static router tree in this build is supported. Preserve
// the literal state for the requested click without executing page data.
export function routerPrediction(view, links, digest) {
  const { source, tree } = view;
  if (!Array.isArray(view.links) || view.links.length > 256) throw Error('Unknown links');
  const paths = [...new Set(view.links)];
  if (!paths.length || paths.length > 64 || !Array.isArray(tree) ||
      paths.some(target => !links.includes(digest(target)))) throw Error('Unexpected page');
  const keys = paths.map(target => digest(JSON.stringify([source, 'prefetch', target])));
  // Only the initial document needs a transition. This build's leaf
  // stores one additional client-only field (empty rendered search).
  let state;
  if (new URL(source).pathname === '/') {
    const leaf = tree[1]?.children;
    if (tree.length !== 5 || tree[0] !== '' || !leaf || Object.keys(tree[1]).length !== 1 ||
        !Array.isArray(leaf) || leaf.length !== 6 || leaf[0] !== '__PAGE__' ||
        !leaf[1] || Object.getPrototypeOf(leaf[1]) !== Object.prototype ||
        Object.keys(leaf[1]).length || leaf[5] !== '' || ![tree, leaf].every(node =>
          node[2] === null && node[3] === null && Number.isSafeInteger(node[4]) && node[4] >= 0)) {
      throw Error('Unsupported state');
    }
    state = encodeURIComponent(JSON.stringify(['', { children: leaf.slice(0, 5) }, ...tree.slice(2)]));
  }
  return {
    keys,
    transition(address) {
      if (!state || !paths.includes(address)) throw Error('Missing action');
      return digest(JSON.stringify([source, 'transition', address, state]));
    },
  };
}
