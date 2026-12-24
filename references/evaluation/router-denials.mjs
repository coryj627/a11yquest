// #243. A denial identity for the frozen two-page measurement only.
// Embedded in both disposable guests. No return value can authorize a read.
export function routerDenial(request, headers, source, clicked, publicAddress, unsafeGuestAction, destination) {
  const url = URL.parse(request.url());
  if (!url || request.resourceType() !== 'fetch' || request.method() !== 'GET' ||
      request.isNavigationRequest() || request.redirectedFrom() || request.postDataBuffer() ||
      request.url().length > 2048 || !/^\?_rsc=[a-zA-Z0-9_-]{16}$/.test(url.search)) return;

  const page = new URL(source);
  const address = url.origin + url.pathname;
  // The two documents are fixed by the offline fixture before either visit.
  if (typeof destination !== 'string' || !destination.startsWith(page.origin + '/') ||
      !/^\/[a-z]{1,31}$/.test(destination.slice(page.origin.length))) return;
  if (url.origin !== page.origin || address + url.search !== request.url() ||
      unsafeGuestAction(url.pathname)) return;

  const allowed = ['accept', 'accept-language', 'user-agent', 'sec-ch-ua', 'sec-ch-ua-mobile', 'sec-ch-ua-platform',
    'rsc', 'next-url', 'next-router-prefetch', 'next-router-segment-prefetch', 'next-router-state-tree'];
  // Exported runners set the en-US locale explicitly.
  if (Object.keys(headers).some(key => !allowed.includes(key)) ||
      (headers['accept-language'] !== undefined && headers['accept-language'] !== 'en-US') ||
      headers.rsc !== '1' || headers['next-url'] !== page.pathname) return;
  const prefetch = headers['next-router-prefetch'];
  const segment = headers['next-router-segment-prefetch'];
  const tree = headers['next-router-state-tree'];
  if (prefetch === '1' && segment === '/_tree' && tree === undefined) {
    // A refused prefetch can refer to a long title in the frozen link list.
    // Never pass it to a host read. The transition still needs publicAddress.
    if ((url.pathname !== '/' && !/^\/[a-z]{1,31}(?:[-/][a-z]{1,31})*$/.test(url.pathname)) ||
        /\b(?:session|secret|token|verify|callback|signature)\b/.test(url.pathname)) return;
    if ((!clicked && page.pathname === '/') || (clicked && source === destination)) {
      return [source, 'prefetch', address];
    }
  } else if (prefetch === undefined && segment === undefined && clicked && page.pathname === '/' &&
      address === destination && tree && tree.length <= 512) {
    try { publicAddress(address); } catch { return; }
    return [source, 'transition', address, tree];
  }
}

// Only the lab worker gets these controls. Change the URL before calling
// native fetch so Chromium sees the new request. Do not rewrite a route
// inside Playwright or manufacture a failure report.
export function varyRouter(page, session, values, mode, record) {
  if (mode === 'pending headers') {
    page.on('request', request => {
      if (request.resourceType() !== 'fetch' ||
          new URL(request.url()).searchParams.get('_rsc') !== 'pending_headers0') return;
      request.allHeaders = () => new Promise(resolve => page.once('close', () => resolve({})));
    });
  }
  const pending = new Map();
  session.on('Network.requestWillBeSent', event => {
    if (event.type !== 'Fetch') return;
    const index = values.indexOf(new URL(event.request.url).searchParams.get('_rsc'));
    if (index >= 0) pending.set(event.requestId, index);
  });
  session.on('Network.loadingFailed', event => {
    const index = pending.get(event.requestId);
    if (index === undefined) return;
    pending.delete(event.requestId);
    if (event.type === 'Fetch' && event.errorText.startsWith('net::ERR_BLOCKED_BY_CLIENT')) record(index);
  });
  return page.addInitScript(({ values, mode }) => {
    const send = window.fetch.bind(window);
    // Disjoint ranges for the two documents, independent of link count.
    const offset = location.pathname === '/' ? 0 : 64;
    let index = offset;
    window.fetch = (input, init) => {
      if (!(input instanceof URL) || !input.searchParams.has('_rsc')) return send(input, init);
      const slot = index++;
      const url = new URL(input);
      url.searchParams.set('_rsc', values[slot]);
      if (slot === 0) {
        if (mode === 'duplicate' || mode === 'pending headers') {
          const duplicate = new URL(url);
          duplicate.searchParams.set('_rsc', mode === 'duplicate' ? values[1] : 'pending_headers0');
          send(duplicate, init).catch(() => {});
        }
        if (mode === 'extra parameter') url.searchParams.append('_rsc', values[1]);
        if (mode === 'other origin') url.hostname = 'other.invalid';
        if (mode === 'unlisted') url.pathname = '/unlisted';
        if (mode === 'substitute') {
          // A valid link in this document, outside the prefetch area.
          const other = [...document.links].find(a => a.pathname.startsWith('/blog/') &&
            a.getBoundingClientRect().top > innerHeight + 200);
          url.pathname = other.pathname;
        }
        if (mode === 'missing prefetch') return Promise.reject(new TypeError('No request'));
        if (mode === 'premature') {
          const headers = new Headers(init.headers);
          headers.delete('next-router-prefetch');
          headers.delete('next-router-segment-prefetch');
          headers.set('next-router-state-tree', 'early');
          return send(url, { ...init, headers });
        }
      }
      if (!offset && !new Headers(init.headers).has('next-router-prefetch')) {
        if (mode === 'missing transition') return Promise.reject(new TypeError('No request'));
        if (mode === 'different transition') url.pathname = '/';
        if (mode === 'changed state') {
          const headers = new Headers(init.headers);
          headers.set('next-router-state-tree', 'changed');
          return send(url, { ...init, headers });
        }
      }
      if (slot === 64 && mode === 'stale source') {
        const headers = new Headers(init.headers);
        headers.set('next-url', '/');
        return send(url, { ...init, headers });
      }
      return send(url, init);
    };
  }, { values, mode });
}
