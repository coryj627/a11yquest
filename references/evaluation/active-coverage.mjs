// #357, #359 and #361. Only the disposable guest and its reviewed ZIP embed this.
// Compare the offline and live inventories in declaration order, independent
// of request, delivery, load and script parsing order.
export function activeDocument(root) {
  const scripts = [...root.scripts];
  const styles = [...root.querySelectorAll('link')];
  const external = scripts[0]?.defer ? undefined : scripts.shift();
  if (scripts.length > 3 || styles.length > 3 || root.querySelectorAll('*').length > 512) throw Error();
  for (const script of scripts) {
    if (script.parentElement !== root.head || !script.defer || script.attributes.length !== 2 ||
        script.textContent || !script.hasAttribute('src')) throw Error();
  }
  for (const style of styles) {
    if (style.parentElement !== root.head || style.rel !== 'stylesheet' || style.attributes.length !== 2 ||
        !style.hasAttribute('href')) throw Error();
  }
  if (external && (external.parentElement !== root.head || external.attributes.length !== 1 ||
      !external.getAttribute('src') || external.textContent)) throw Error();
  const order = [...root.querySelectorAll('script,link')].map(el => el.tagName);
  const controls = [...root.querySelectorAll('a,h1,h2,h3,h4,h5,h6')].map(el =>
    [el.tagName, el.getAttribute('href'), el.textContent]);
  return { source: external?.getAttribute('src') ?? null, script: scripts.map(el => el.getAttribute('src')),
    stylesheet: styles.map(el => el.getAttribute('href')), order, controls };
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

// Each new document owns its own request map. A repeated declaration can
// share one Chromium request, so reject it even if both elements load.
export function firstParty(native, counts, stop, testOnly) {
  const digest = value => hash('sha256', JSON.stringify(value));
  const pins = [];
  const fixed = limitedCoverage().firstPartyPerPage;
  let page, expected;
  const proof = counts.firstParty = { documents: 0, scriptLoads: 0, styleLoads: 0, parsed: 0 };
  if (!fixed) proof.byPage = [];
  function find(kind, url) {
    if (!page || page.sealed || native.current() !== page.doc) return;
    const item = page.files.get(url);
    if (item && item.kind === kind) return item;
  }

  return {
    pins,
    expect(reviewed) { expected = reviewed; },
    // During replay the warning describes the reviewed scope. Only the
    // current guest's confirmed loads contribute to the measured totals.
    get scope() { return expected ?? pins; },
    open(doc, url, body, inventory) {
      if (page && !page.sealed) return stop('unfinished');
      if (fixed && (inventory.script.length !== fixed.scripts || inventory.stylesheet.length !== fixed.stylesheets)) {
        return stop('assetCount');
      }
      const pin = { document: digest([url, hash('sha256', body)]), script: [], stylesheet: [] };
      const prior = expected?.[pins.length];
      if (expected && (prior?.document !== pin.document || prior.script.length !== inventory.script.length ||
          prior.stylesheet.length !== inventory.stylesheet.length)) return stop('pageChanged');
      page = { doc, inventory, pin, prior, files: new Map() };
      pins.push(pin);
      for (const kind of ['script', 'stylesheet']) {
        for (const [index, path] of inventory[kind].entries()) {
          const file = publicAddress(new URL(path, url).href);
          if (file.origin !== new URL(url).origin || file.pathname !== path ||
              !path.endsWith(kind === 'script' ? '.js' : '.css') ||
              unsafeGuestAction(path)) return stop('assetScope');
          if (page.files.has(file.href)) return stop('assetDuplicate');
          page.files.set(file.href, { kind, index });
        }
      }
    },
    requested(event) {
      if (!['Script', 'Stylesheet'].includes(event.type)) return false;
      const item = find(event.type.toLowerCase(), event.request.url);
      if (!item) return false;
      const { doc } = page;
      const entry = doc.requests.get(event.request.url);
      if (!entry || item.id || entry.requestId !== event.requestId || event.frameId !== doc.frame ||
          event.loaderId !== doc.loader || event.initiator?.type !== 'parser' || event.initiator.url !== doc.url ||
          event.initiator.stack || event.request.isLinkPreload) return stop('assetIdentity');
      item.id = event.requestId;
      return true;
    },
    accepts(request) {
      const item = find(request.resourceType(), request.url());
      if (!item || item.requested || request.isNavigationRequest() || request.postDataBuffer() ||
          request.headers().authorization) return false;
      item.requested = true;
      return true;
    },
    // After Chromium's native hold and the ordinary response checks, before
    // releasing any bytes. The URL selects the slot, never the next reply.
    check(kind, url, { headers, body }) {
      const item = find(kind, url);
      if (!item?.requested || !item.id || page.pin[kind][item.index] ||
          page.doc.requests.get(url)?.requestId !== item.id) return stop('assetIdentity');
      const value = digest([url, headers['content-type'], hash('sha256', body)]);
      if (page.prior && page.prior[kind][item.index] !== value) return stop('assetChanged');
      page.pin[kind][item.index] = value;
    },
    received(event) {
      if (!['Script', 'Stylesheet'].includes(event.type)) return false;
      const url = event.response.url;
      const item = find(event.type.toLowerCase(), url);
      if (!item || item.received || item.id !== event.requestId || !page.pin[item.kind][item.index] ||
          !page.doc.requests.get(url)?.received) return false;
      item.received = true;
      return true;
    },
    report(text) {
      if (!page || page.sealed || native.current() !== page.doc) return stop('assetEvent');
      if (text.startsWith('ready ')) {
        if (page.ready || text.slice(6) !== JSON.stringify(page.inventory)) return stop('rendered');
        page.ready = true;
        return;
      }
      const [, kind, url] = text.split(' ');
      const item = find(kind, url);
      if (!item || item.loaded || !page.pin[kind][item.index]) return stop('assetEvent');
      if (testOnly.omit !== kind && testOnly.omit !== kind + ':' + item.index) item.loaded = true;
    },
    confirm() {
      if (page?.sealed) return;
      if (!page?.ready) return stop('inventoryMissing');
      const { doc, files, inventory } = page;
      const scripts = inventory.script.length, stylesheets = inventory.stylesheet.length;
      if (native.current() !== doc) return stop('assetDocument');
      if (doc.deliveries.size !== files.size + 1 || doc.scripts.size !== scripts) return stop('assetDelivery');
      const parsed = new Set();
      for (const entry of doc.scripts.values()) {
        const bytes = doc.deliveries.get(entry.url);
        if (files.get(entry.url)?.kind !== 'script' || parsed.has(entry.url) || !bytes ||
            entry.hash !== hash('sha256', bytes)) return stop('assetSource');
        parsed.add(entry.url);
      }
      for (const [url, item] of files) {
        if (!item.received || !doc.requests.get(url)?.received) return stop('assetDelivery');
        if (!item.loaded) return stop(item.kind === 'script' ? 'scriptLoad' : 'styleLoad');
      }
      page.sealed = true;
      proof.byPage?.push({ scripts: parsed.size, stylesheets });
      proof.documents++;
      proof.parsed += parsed.size;
      proof.scriptLoads += scripts;
      proof.styleLoads += stylesheets;
    },
  };
}
