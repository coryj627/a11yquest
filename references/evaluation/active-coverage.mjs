// #357, #359, #361 and #363. Only the disposable guest and its reviewed ZIP embed this.
// Compare the offline and live inventories in declaration order, independent
// of request, delivery, load and script parsing order.
export function activeDocument(root, multiple) {
  const script = [], stylesheet = [], order = [], external = [];
  let source = null;
  if (root.querySelectorAll('*').length > 512) throw Error('elementLimit');
  for (const el of root.querySelectorAll('script,link')) {
    const js = el instanceof HTMLScriptElement;
    const path = el.getAttribute(js ? 'src' : 'href');
    if (el.parentElement !== root.head) throw Error('fileLocation');
    if (!path || el.textContent) throw Error('fileContents');
    const withheld = multiple && path.startsWith('https://');
    if (js) {
      if (el.attributes.length !== (el.defer ? 2 : 1)) throw Error('scriptAttributes');
      if (!el.defer && !withheld) {
        if (multiple || source || script.length) throw Error('scriptMode');
        source = path;
      }
    } else if (el.rel !== 'stylesheet' || el.attributes.length !== 2) throw Error('linkShape');
    const kind = js ? 'script' : 'stylesheet';
    order.push([kind, Boolean(el.defer), Boolean(withheld)]);
    if (withheld) external.push({ kind, path });
    else if (!js || el.defer) (js ? script : stylesheet).push(path);
  }
  // In the multiple-refusal trial, both blocked and delivered elements
  // consume the per-kind allowance. Keep the original single-script control.
  if (root.scripts.length - Number(!!source) > 3 || root.querySelectorAll('link').length > 3) throw Error('fileLimit');
  const controls = [...root.querySelectorAll('a,h1,h2,h3,h4,h5,h6')].map(el =>
    [el.tagName, el.getAttribute('href'), el.textContent]);
  return { source, script, stylesheet, order, controls, ...(multiple && { external }) };
}

// Use a browser-only binding instead of reading reports from application
// console output. Bind it to this frame and each fresh document context.
export async function observeAssets(native, observe, key, report, stop, multiple) {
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
    source: '(' + observe + ')(' + JSON.stringify(key) + ', ' + activeDocument + ', ' + multiple + ')' });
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
      if (inventory.external) {
        // This binds declarations only. The guest never reads external bytes.
        pin.blocked = inventory.external.map(({ kind, path }, index) => ({
          kind, digest: digest([pin.document, index, kind, path]),
        }));
        if (prior && JSON.stringify(pin.blocked) !== JSON.stringify(prior.blocked)) return stop('refusalChanged');
      }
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
