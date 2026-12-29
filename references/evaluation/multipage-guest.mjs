// #394. Three independently loaded HTML documents, with each resource
// bound to its requesting page. The ZIP returns only an evidence digest.
import assert from 'node:assert/strict';
import { boundary, fingerprint, isolated } from './application-runtime.mjs';
import { receipt } from './on-demand-guest.mjs';
import { bytes, documents, resource } from './multipage-assets.mjs';
import { virtual } from './comparison-browser.mjs';
import { prepareAction } from '../../skills/a11yquest-playwright/scripts/discovered.mjs';

const exact = (page, role, name) => page.getByRole(role, { name, exact: true });

// An element handle disappears on full navigation. Capture the native
// click in a named browser world before the matching document can be read.
async function observer(session) {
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

async function sample(page, heading, nav, witness) {
  const main = page.getByRole('main');
  assert.equal(await main.count(), 1);
  const first = main.getByRole('heading').first();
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
  const links = nav.getByRole('link');
  assert(await nav.isVisible() && await links.count() > 0, 'Contents missing');
  // The current chapter can also expose an in-page link to its heading.
  // Verify the document link separately. Activation still requires one match.
  const addresses = await exact(nav, 'link', heading).evaluateAll(nodes => nodes.map(node => node.href));
  assert.equal(addresses.filter(url => url === page.url()).length, 1);
  assert(addresses.every(url => url === page.url() || url.startsWith(page.url() + '#')));
  return { ...layout, level: node.level, links: await links.count() };
}

async function activate(page, nav, guard, plan, next, url, witness) {
  const { input } = plan;
  const link = exact(nav, 'link', next.heading);
  assert.equal(await link.count(), 1, 'Ambiguous contents link');
  assert(await link.isVisible() && await link.isEnabled());
  const tabs = [];
  if (input === 'keyboard') {
    for (let i = 0; i < 24; i++) {
      guard.confirm();
      await page.keyboard.press('Tab');
      const active = page.locator(':focus');
      const [node] = await active.ariaSnapshotJSON({ timeout: 1000 });
      tabs.push([node.role, fingerprint(node.name ?? '')]);
      if (await link.and(active).count()) break;
    }
    assert.equal(await link.and(page.locator(':focus-visible')).count(), 1, 'Keyboard target missing');
  }
  const state = await witness.inspect(({ url, navigation, keyboard, name }) => {
    const links = [...document.links].filter(a => a.href === url &&
      a.closest('nav')?.getAttribute('aria-label') === navigation);
    const [el] = links;
    // Numbered chapters may have a visible prefix hidden from the accessibility tree.
    const valid = () => links.length === 1 && el instanceof HTMLAnchorElement && el.href === url &&
      el.closest('nav')?.getAttribute('aria-label') === navigation &&
      !document.querySelector('base') && !el.matches('[download],[ping],[onclick],[aria-expanded],[aria-haspopup]') &&
      (!el.target || el.target === '_self') && el.innerText.trim().replace(/^[0-9.]+\s+/, '') === name &&
      el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) &&
      (!keyboard || (document.activeElement === el && el.matches(':focus-visible')));
    if (!valid()) throw Error();
    window.addEventListener('click', event => {
      const trusted = event.isTrusted && event.detail === (keyboard ? 0 : 1) &&
        event.composedPath().includes(el) && valid();
      globalThis.multipageEvidence(trusted ? 'trusted' : 'refused');
    }, true);
    const css = getComputedStyle(el);
    return { focus: el === document.activeElement, outline: [css.outlineStyle, css.outlineWidth, css.outlineColor],
      paint: [css.color, css.backgroundColor, css.textDecorationLine] };
  }, { url, navigation: plan.navigation, keyboard: input === 'keyboard', name: next.heading });
  assert.equal(state.focus, input === 'keyboard');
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
  const stages = [], controls = [], views = [];
  let index = 0, current = new Set(), sealed = false;
  const guard = boundary(page.context(), page, files, undefined, {
    asset(url) {
      assert(url.startsWith(origin + '/') && files.size < 64);
      const file = resource(url.slice(origin.length));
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
      await deliver(route, file, index);
    },
  });
  const witness = await observer(await guard.install());
  try {
    page.setDefaultTimeout(5000);
    guard.arm(origin + docs[0].path);
    await page.goto(origin + docs[0].path, { waitUntil: 'load' });
    for (;;) {
      guard.confirm();
      const nav = exact(page, 'navigation', plan.navigation);
      assert.equal(await nav.count(), 1);
      views.push(await sample(page, plan.pages[index].heading, nav, witness));
      guard.settled();
      sealed = true;
      const stage = [...current].sort();
      await complete(index, stage);
      stages.push(stage);
      if (index === docs.length - 1) break;
      current = new Set();
      index++;
      sealed = false;
      controls.push(await activate(page, nav, guard, plan, plan.pages[index], origin + docs[index].path, witness));
    }
    await guard.finish();
    return { views, controls, stages };
  } catch (error) {
    guard.check();
    throw error;
  }
}

export async function visit(chromium, plan, scope, channel, prior) {
  assert.deepEqual(scope, { study: 'multipage', firstVisit: 'untrusted-v1' });
  const pins = new Map(prior?.receipts), received = new Map();
  let size = 0;
  try {
    return await isolated(chromium, false, async (context, page) => {
      const evidence = await measure(page, virtual, plan, async (route, file, index) => {
        const key = file.id;
        if (prior) assert(prior.stages[index].includes(key) && pins.has(key));
        const response = await channel.read(key);
        const body = bytes(file, response);
        size += body.length;
        assert(size <= 12 * 1024 ** 2);
        const pin = receipt(key, response.headers, body);
        if (prior) assert.equal(pin, pins.get(key), 'Changed response');
        if (received.has(key)) assert.equal(pin, received.get(key));
        received.set(key, pin);
        await route.fulfill({ status: 200, headers: response.headers, body });
      }, async (index, stage) => {
        if (prior) assert.deepEqual(stage, prior.stages[index]);
        const digest = fingerprint([...received].sort());
        assert.equal(await channel.predict(stage, digest), fingerprint([index, stage, digest]));
      });
      if (prior) assert.deepEqual([...received].sort(), prior.receipts);
      return evidence;
    });
  } catch (error) {
    channel.cancel();
    throw error;
  }
}
