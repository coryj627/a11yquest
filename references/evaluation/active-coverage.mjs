// #357. Embedded only in the disposable guest and its reviewed ZIP.
// The offline parser and the live isolated world take the same inventory.
// Only one plain blocking external script may precede the deferred script.
export function activeDocument(root) {
  const scripts = [...root.scripts];
  const styles = [...root.querySelectorAll('link')];
  if (scripts.length < 1 || scripts.length > 2 || styles.length !== 1 ||
      root.querySelectorAll('*').length > 512) throw Error();
  const [script, external] = scripts.reverse();
  const [style] = styles;
  if (script.parentElement !== root.head || !script.defer || script.attributes.length !== 2 ||
      script.textContent || !script.hasAttribute('src') ||
      style.parentElement !== root.head || style.rel !== 'stylesheet' || style.attributes.length !== 2 ||
      !style.hasAttribute('href')) throw Error();
  if (external && (external.parentElement !== root.head || external.attributes.length !== 1 ||
      !external.getAttribute('src') || external.textContent)) throw Error();
  const controls = [...root.querySelectorAll('a,h1,h2,h3,h4,h5,h6')].map(el =>
    [el.tagName, el.getAttribute('href'), el.textContent]);
  return { source: external?.getAttribute('src') ?? null, script: script.getAttribute('src'),
    stylesheet: style.getAttribute('href'), controls };
}

// Use a browser-only binding instead of reading reports from application
// console output. Bind it to this frame and each fresh document context.
export async function observeAssets(native, observe, key, report, stop) {
  const { session, current } = native;
  let context, document;
  session.on('Runtime.executionContextCreated', ({ context: world }) => {
    if (world.name !== key) return;
    document = current();
    if (!document || world.auxData?.isDefault !== false || world.auxData.frameId !== document.frame) return stop('world');
    context = world.id;
  });
  session.on('Runtime.bindingCalled', ({ name, executionContextId, payload }) => {
    if (name !== key) return;
    if (!context || context !== executionContextId || document !== current()) return stop('world');
    report(payload);
  });
  await session.send('Runtime.enable');
  await session.send('Runtime.addBinding', { name: key, executionContextName: key });
  await session.send('Page.addScriptToEvaluateOnNewDocument', { worldName: key,
    source: '(' + observe + ')(' + JSON.stringify(key) + ', ' + activeDocument + ')' });
}

// One exact script and stylesheet per document, no imports or secondary
// loads. Track by kind and document so response ordering has no authority.
export function firstParty(native, counts, stop, testOnly) {
  const digest = value => hash('sha256', JSON.stringify(value));
  const pins = [];
  let page, expected;
  const proof = counts.firstParty = { documents: 0, scriptLoads: 0, styleLoads: 0, parsed: 0 };
  const valid = kind => page && !page.sealed && native.current() === page.doc &&
    (kind === 'script' || kind === 'stylesheet');

  return {
    pins,
    expect(reviewed) { expected = reviewed; },
    open(doc, url, body, inventory) {
      if (page && !page.sealed) return stop('unfinished');
      const pin = { document: digest([url, hash('sha256', body)]) };
      const prior = expected?.[pins.length];
      if (expected && prior?.document !== pin.document) return stop('pageChanged');
      page = { doc, inventory, pin, prior };
      pins.push(pin);
      for (const kind of ['script', 'stylesheet']) {
        const path = inventory[kind];
        const file = publicAddress(new URL(path, url).href);
        if (file.origin !== new URL(url).origin || file.pathname !== path ||
            !path.endsWith(kind === 'script' ? '.js' : '.css') ||
            unsafeGuestAction(path)) return stop('assetScope');
        page[kind] = { url: file.href };
      }
    },
    requested(event) {
      if (!['Script', 'Stylesheet'].includes(event.type)) return false;
      const kind = event.type.toLowerCase();
      if (!valid(kind) || event.request.url !== page[kind].url) return false;
      const item = page[kind], doc = page.doc;
      const entry = doc.requests.get(item.url);
      if (!entry || item.id || entry.requestId !== event.requestId || event.frameId !== doc.frame ||
          event.loaderId !== doc.loader || event.initiator?.type !== 'parser' || event.initiator.url !== doc.url ||
          event.initiator.stack || event.request.isLinkPreload) stop('assetIdentity');
      item.id = event.requestId;
      return true;
    },
    accepts(request) {
      const kind = request.resourceType();
      if (!valid(kind) || request.isNavigationRequest() || request.postDataBuffer() ||
          request.headers().authorization || page[kind].url !== request.url() || page[kind].requested) return false;
      page[kind].requested = true;
      return true;
    },
    // Called after Chromium's native hold and the ordinary response checks,
    // before providing the bytes to Chromium or releasing the hold.
    check(kind, url, { headers, body }) {
      if (!valid(kind) || !page[kind].requested || page[kind].url !== url || page.pin[kind] ||
          !page[kind].id || page.doc.requests.get(url)?.requestId !== page[kind].id) return stop('assetIdentity');
      const value = digest([url, headers['content-type'], hash('sha256', body)]);
      if (page.prior && page.prior[kind] !== value) return stop('assetChanged');
      page.pin[kind] = value;
    },
    received(event) {
      if (!['Script', 'Stylesheet'].includes(event.type)) return false;
      const kind = event.type.toLowerCase();
      return valid(kind) && page[kind].id === event.requestId && page.pin[kind] &&
        page[kind].url === event.response.url && page.doc.requests.get(page[kind].url)?.received;
    },
    report(text) {
      if (!page || page.sealed || native.current() !== page.doc) return stop('assetEvent');
      if (text.startsWith('ready ')) {
        if (page.ready || text.slice(6) !== JSON.stringify(page.inventory)) return stop('rendered');
        page.ready = true;
        return;
      }
      for (const kind of ['script', 'stylesheet']) {
        const item = page[kind];
        if (text !== 'load ' + item.url) continue;
        if (item.loaded || !page.pin[kind]) return stop('assetEvent');
        if (testOnly.omit !== kind) item.loaded = true;
        return;
      }
      stop('assetEvent');
    },
    confirm() {
      if (page?.sealed) return;
      if (!page?.ready) return stop('inventoryMissing');
      if (!valid('script')) return stop('assetDocument');
      if (!page.script.loaded) return stop('scriptLoad');
      if (!page.stylesheet.loaded) return stop('styleLoad');
      const { doc, script, stylesheet } = page;
      if (!doc.requests.get(script.url)?.received || !doc.requests.get(stylesheet.url)?.received ||
          doc.deliveries.size !== 3 || doc.scripts.size !== 1) return stop('assetDelivery');
      const [parsed] = doc.scripts.values();
      if (parsed.url !== script.url || parsed.hash !== hash('sha256', doc.deliveries.get(script.url))) return stop('assetSource');
      page.sealed = true;
      proof.documents++;
      proof.parsed++;
      proof.scriptLoads++;
      proof.styleLoads++;
    },
  };
}
