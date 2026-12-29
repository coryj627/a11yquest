// #394. Three independently loaded HTML documents, with each resource
// bound to its requesting page. The ZIP returns only an evidence digest.
import assert from 'node:assert/strict';
import { boundary, fingerprint, isolated } from './application-runtime.mjs';
import { articleGuard, coverage, coveragePage, inventory, providerFile } from './article-dependencies.mjs';
import { receipt } from './on-demand-guest.mjs';
import { bytes, destination, documents, label, resource, selectorFile } from './multipage-assets.mjs';
import { virtual } from './comparison-browser.mjs';
import { prepareAction } from '../../skills/a11yquest-playwright/scripts/discovered.mjs';

const exact = (page, role, name) => page.getByRole(role, { name, exact: true });

// An element handle disappears on full navigation. Capture the native
// click in a named browser world before the matching document can be read.
export async function observer(session) {
  const worldName = 'multipageEvidence';
  let context, activation;
  await session.send('Runtime.enable');
  await session.send('Runtime.addBinding', { name: worldName, executionContextName: worldName });
  session.on('Runtime.bindingCalled', event => {
    if (event.name !== worldName) return;
    activation = event.executionContextId === context && !activation ? event.payload : 'unexpected';
  });
  return {
    async inspect(fn, value) {
      const { frameTree: { frame } } = await session.send('Page.getFrameTree');
      const { executionContextId } = await session.send('Page.createIsolatedWorld', { frameId: frame.id, worldName });
      context = executionContextId;
      const { result, exceptionDetails } = await session.send('Runtime.callFunctionOn', {
        executionContextId, functionDeclaration: fn.toString(), arguments: [{ value }],
        awaitPromise: true, returnByValue: true,
      });
      assert(!exceptionDetails, 'Missing observation');
      return result.value;
    },
    confirm() {
      assert.equal(activation, 'trusted', 'Unverified activation');
      activation = undefined;
    },
  };
}

// Explicit areas narrow the search. A request without an area must
// match once on the whole page before we infer its landmark.
function areaRoot(page, area, navigation) {
  if (area === 'page') return page;
  if (area === 'main') return page.getByRole('main');
  const root = area === 'header' ? page.getByRole('banner') : page;
  return navigation === undefined ? root.getByRole('navigation') : exact(root, 'navigation', navigation);
}

// Called by Chromium outside the site's JS world. Discovery and trusted
// input must agree on the same native anchor, even after a focus handler.
async function inspectAnchor({ current, url, area, navigation, name, raw, keyboard, text }) {
  if (keyboard === undefined) {
    await document.fonts.ready;
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  }
  // Check native ancestry again at the trusted event. A main link
  // cannot be a nested menu or a sidebar with the same label.
  function belongs(a) {
    // A fixed-path grant already specifies its one named native index.
    if (area === undefined) return a.closest('nav')?.getAttribute('aria-label') === navigation;
    const nav = a.closest('nav,[role="navigation"]');
    const header = a.closest('header,[role="banner"]');
    const main = a.closest('main,[role="main"]');
    if (a.closest('footer,[role="contentinfo"]')) return false;
    if (area === 'main') return !!main && !nav && !header && !a.closest('aside,[role="complementary"]');
    if (!nav || (nav.getAttribute('aria-label') ?? '') !== navigation) return false;
    if (area === 'header') return !!header && header.contains(nav) && !main && !a.closest('aside,[role="complementary"]');
    return !header;
  }
  const links = [...document.links].filter(a => a.href === url && belongs(a));
  const [el] = links;
  const valid = () => location.href === current && links.length === 1 && el instanceof HTMLAnchorElement &&
    el.href === url && belongs(el) &&
    !document.querySelector('base') && !el.matches('[download],[ping],[onclick],[aria-expanded],[aria-haspopup]') &&
    (!el.target || el.target === '_self') && el.innerText.trim().replace(/^[0-9.]+\s+/, '') === name &&
    el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) &&
    (raw === undefined || (el.getAttribute('href') === raw && el.tabIndex >= 0 && !el.hasAttribute('referrerpolicy') &&
      !el.closest('[inert],[hidden],[aria-hidden=true],[aria-disabled=true]'))) &&
    (text === undefined || el.innerText.trim() === text) &&
    (!keyboard || (document.activeElement === el && el.matches(':focus-visible')));
  if (!valid()) return null;
  if (keyboard === undefined) return el.innerText.trim();
  window.addEventListener('click', event => {
    const trusted = event.isTrusted && event.detail === (keyboard ? 0 : 1) &&
      event.composedPath().includes(el) && valid();
    globalThis.multipageEvidence(trusted ? 'trusted' : 'refused');
  }, true);
  const css = getComputedStyle(el);
  return { focus: el === document.activeElement, outline: [css.outlineStyle, css.outlineWidth, css.outlineColor],
    paint: [css.color, css.backgroundColor, css.textDecorationLine] };
}

// Both renderers locate the requested name independently. Match the
// same native anchor, literal href and visible text in a separate JS world.
export async function chapterLink(page, witness, name, requested = 'page') {
  const link = exact(areaRoot(page, requested), 'link', name);
  const matches = await link.count();
  assert(matches, 'Missing link in requested area');
  assert.equal(matches, 1, 'Ambiguous chapter');
  assert(await link.isVisible() && await link.isEnabled());
  let area = requested;
  if (requested === 'page') {
    if (await link.and(exact(areaRoot(page, 'header'), 'link', name)).count()) area = 'header';
    else if (await link.and(exact(areaRoot(page, 'navigation'), 'link', name)).count()) area = 'navigation';
    else area = 'main';
  }
  const container = areaRoot(page, area).filter({ has: exact(page, 'link', name) });
  assert.equal(await container.count(), 1, 'Missing link area');
  const navigation = area === 'main' ? null : (await container.getAttribute('aria-label') ?? '');
  if (area !== 'main') assert(label(navigation) || (area === 'header' && navigation === ''));
  const scope = areaRoot(page, area, navigation);
  assert.equal(await scope.count(), 1, 'Ambiguous link area');
  assert.equal(await link.and(exact(scope, 'link', name)).count(), 1, 'Changed link area');
  const raw = await link.getAttribute('href');
  const current = page.url();
  const { path } = destination(current, raw);
  const url = new URL(path, current).href;
  const text = await witness.inspect(inspectAnchor, { current, url, area, navigation, name, raw });
  assert(text && text.length <= 128, 'Unverified chapter link');
  assert.equal(await link.getAttribute('href'), raw);
  return { from: new URL(current).pathname, area, navigation, name, raw, path, text };
}

async function sample(page, heading, witness, contents, fixed) {
  const main = page.getByRole('main');
  assert.equal(await main.count(), 1);
  const first = main.getByRole('heading').first();
  if (heading === undefined) {
    const [node] = await first.ariaSnapshotJSON({ timeout: 1000 });
    assert(label(node.name));
    heading = node.name;
  }
  const target = exact(main, 'heading', heading);
  assert.equal(await target.count(), 1, 'Missing chapter heading');
  assert(await first.and(target).isVisible(), 'Wrong chapter heading');
  const [node] = await target.ariaSnapshotJSON({ timeout: 1000 });
  const layout = await witness.inspect(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].map(image => image.decode()));
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const title = document.querySelector('main :is(h1,h2,h3,h4,h5,h6)');
    const style = getComputedStyle(title);
    const links = [...document.querySelectorAll('link[rel="stylesheet"]')];
    return {
      heading: title.innerText.trim(),
      styles: links.filter(link => link.sheet).length, linked: links.length,
      fonts: [...document.fonts].filter(font => font.status === 'loaded').map(font => font.family).sort(),
      face: [style.fontFamily, style.fontSize, style.fontWeight, style.color],
      width: document.documentElement.clientWidth,
      viewport: [innerWidth, innerHeight],
      scrollable: document.documentElement.scrollHeight > innerHeight,
      images: document.images.length,
      focus: document.activeElement.localName,
    };
  });
  assert.equal(layout.heading, heading);
  assert(layout.linked && layout.styles && layout.fonts.length, 'Styles or fonts missing');
  // A chapter index can expose both a current document and an
  // in-page heading link. Article pages need no self-link.
  let links = await page.getByRole('link').count();
  if (contents) {
    const nav = exact(page, 'navigation', contents);
    const count = await nav.count();
    assert(count <= 1 && (!fixed || count === 1), 'Ambiguous contents');
    if (count) {
      links = await nav.getByRole('link').count();
      assert(await nav.isVisible() && links > 0, 'Contents missing');
      const addresses = await exact(nav, 'link', heading).evaluateAll(nodes => nodes.map(node => node.href));
      if (fixed || addresses.length) {
        assert.equal(addresses.filter(url => url === page.url()).length, 1);
        assert(addresses.every(url => url === page.url() || url.startsWith(page.url() + '#')));
      }
    }
  }
  return { ...layout, level: node.level, links };
}

async function activate(page, guard, plan, index, url, witness, proposal) {
  const { input } = plan;
  const next = proposal ? { heading: proposal.name } : plan.pages[index];
  const nav = areaRoot(page, proposal?.area, proposal ? proposal.navigation : plan.navigation);
  const link = exact(nav, 'link', next.heading);
  assert.equal(await link.count(), 1, 'Ambiguous contents link');
  assert(await link.isVisible() && await link.isEnabled());
  const tabs = [];
  if (input === 'keyboard') {
    for (let i = 0; i < 24; i++) {
      guard.confirm();
      await page.keyboard.press('Tab');
      guard.confirm();
      assert.equal(await link.count(), 1, 'Link changed before activation');
      const active = page.locator(':focus');
      const [node] = await active.ariaSnapshotJSON({ timeout: 1000 });
      tabs.push([node.role, fingerprint(node.name ?? '')]);
      if (await link.and(active).count()) break;
    }
    assert.equal(await link.and(page.locator(':focus-visible')).count(), 1, 'Keyboard target missing');
  }
  if (proposal) {
    const current = await chapterLink(page, witness, next.heading, plan.areas?.[index - 1]);
    assert.deepEqual(current, proposal, 'Link changed before activation');
  }
  const state = await witness.inspect(inspectAnchor, { current: page.url(), url,
    area: proposal?.area, navigation: proposal ? proposal.navigation : plan.navigation,
    keyboard: input === 'keyboard', name: next.heading, raw: proposal?.raw, text: proposal?.text });
  assert(state && state.focus === (input === 'keyboard'), 'Unverified chapter input');
  const pinned = await prepareAction(page, link, { url, input: 'click', presentation: 'text',
    control: { role: 'link', name: next.heading }, navigation: { area: 'page' } });
  try {
    guard.settled();
    guard.arm(url);
    if (input === 'keyboard') {
      assert.equal(await link.and(page.locator(':focus-visible')).count(), 1, 'Focus changed');
      await page.keyboard.press('Enter');
    } else await pinned.act();
    await page.waitForURL(candidate => candidate.href === url, { waitUntil: 'load' });
    guard.confirm();
    return { tabs, ...state };
  } finally { await pinned.dispose(); }
}

// The ordinary Chromium comparison supplies its own strictly local
// delivery callback. No passthrough is available to the ZIP runner.
export async function measure(page, origin, plan, deliver, complete) {
  const docs = documents(plan);
  const files = new Map(docs.map(file => [origin + file.path, file]));
  const stages = [], controls = [], views = [], destinations = [];
  const blocks = plan.limited || plan.external ? articleGuard(origin, files, plan.external) : undefined;
  let index = 0, current = new Set(), sealed = false;
  const guard = boundary(page.context(), page, files, undefined, {
    asset(url) {
      assert(files.size < 64);
      const local = url.startsWith(origin + '/');
      assert(local || (plan.external && !plan.catalog && !plan.fromHTML), 'Unexpected origin');
      const file = local ? resource(url.slice(origin.length), undefined, !!(plan.limited || plan.external)) :
        providerFile(url, origin);
      if (!local) assert(plan.external.includes(file.id), 'Outside provider scope');
      assert.notEqual(file.type, 'document');
      files.set(url, file);
      return file;
    },
    async send(route, file, owner) {
      const request = route.request();
      const headers = request.headers();
      assert(!sealed && owner === origin + docs[index].path && !current.has(file.id));
      assert(!request.redirectedFrom() && !headers.cookie && !headers.authorization && !headers['proxy-authorization']);
      if (file.type === 'document' && index) witness.confirm();
      current.add(file.id);
      await deliver(route, file, index, files);
    },
  }, blocks);
  const witness = await observer(await guard.install());
  try {
    page.setDefaultTimeout(5000);
    guard.arm(origin + docs[0].path);
    await page.goto(origin + docs[0].path, { waitUntil: 'load' });
    for (;;) {
      guard.confirm();
      const name = plan.names?.[index];
      const proposal = name && await chapterLink(page, witness, name, plan.areas?.[index]);
      if (proposal) {
        assert(!files.has(origin + proposal.path) && files.size < 64, 'Revisited document');
        if (!index && plan.retain) assert.equal(fingerprint(proposal), plan.retain, 'First link changed');
      }
      const heading = plan.names ? plan.names[index - 1] : plan.pages[index].heading;
      const target = proposal ?? destinations.at(-1);
      const contents = target?.area === 'navigation' ? target.navigation : plan.navigation;
      const view = await sample(page, heading, witness, contents, !!plan.pages);
      guard.settled();
      if (blocks) {
        // Chromium can expose link.sheet even after a network refusal.
        const loaded = blocks.loads();
        view.sheetObjects = view.styles;
        view.styles = loaded.stylesheet;
        view.scripts = loaded.script;
        view.refusals = loaded.blocked;
      }
      views.push(view);
      sealed = true;
      const stage = [...current].sort();
      await complete(index, stage, proposal);
      if (proposal) {
        const file = resource(proposal.path, 'document');
        docs.push(file);
        files.set(origin + file.path, file);
        destinations.push(proposal);
      }
      stages.push(stage);
      if (index === docs.length - 1) break;
      current = new Set();
      index++;
      sealed = false;
      controls.push(await activate(page, guard, plan, index, origin + docs[index].path, witness, proposal));
    }
    await guard.finish();
    return { views, controls, stages, ...(plan.names && { destinations }) };
  } catch (error) {
    guard.check();
    throw error;
  }
}

export async function visit(chromium, plan, scope, channel, prior) {
  assert.deepEqual(scope, { study: 'multipage', firstVisit: 'untrusted-v1', ...(plan.names && { discover: true }) });
  const pins = new Map(prior?.receipts), received = new Map();
  const pages = [];
  const article = plan.limited || plan.external;
  const discovery = plan.fromHTML && { providers: prior?.providerSet ?? plan.retainProviders };
  if (prior && article) assert.deepEqual(prior.coverage, coverage(plan, prior.coverage.pages));
  let size = 0;
  try {
    return await isolated(chromium, false, async (context, page) => {
      const evidence = await measure(page, virtual, plan, async (route, file, index, files) => {
        const key = file.id;
        if (prior) assert(prior.stages[index].includes(key) && pins.has(key));
        const response = await channel.read(key);
        const body = bytes(file, response);
        size += body.length;
        assert(size <= 12 * 1024 ** 2);
        const pin = receipt(key, response.headers, body);
        if (prior) assert.equal(pin, pins.get(key), 'Changed response');
        if (article && file.type === 'document') {
          const entries = response.dependencies.map(({ path, kind }) => [path, kind]);
          file.dependencies = inventory(entries, virtual, plan.external, plan.catalog, discovery);
          // A filename need not indicate the type. Install only the exact
          // typed declarations verified against this document and review.
          if (plan.catalog || plan.fromHTML) for (const { path, kind } of file.dependencies) {
            if (!path.includes('?')) continue;
            const selected = selectorFile(path, kind, virtual);
            const address = (selected.origin ?? virtual) + selected.path;
            assert(files.has(address) || files.size < 64);
            files.set(address, selected);
          }
          const pageRecord = coveragePage(file.dependencies, pin);
          if (prior) assert.deepEqual(pageRecord, prior.coverage.pages[index]);
          pages.push(pageRecord);
        }
        if (received.has(key)) assert.equal(pin, received.get(key));
        received.set(key, pin);
        await route.fulfill({ status: 200, headers: response.headers, body });
      }, async (index, stage, proposal) => {
        if (prior) {
          assert.deepEqual(stage, prior.stages[index]);
          if (proposal) assert.deepEqual(proposal, prior.destinations[index]);
        }
        const digest = fingerprint(article ? [[...received].sort(), pages[index]] : [...received].sort());
        const proof = proposal ? fingerprint([digest, proposal]) : digest;
        assert.equal(await channel.predict(stage, proof), fingerprint([index, stage, proof]));
      });
      if (prior) assert.deepEqual([...received].sort(), prior.receipts);
      if (plan.fromHTML) evidence.providerSet = discovery.providers;
      if (article) evidence.coverage = coverage(plan, pages);
      return evidence;
    });
  } catch (error) {
    channel.cancel();
    throw error;
  }
}
