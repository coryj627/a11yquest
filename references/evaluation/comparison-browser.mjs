// Opt-in local fixtures only. The reference can read a private loopback instance.
// A trusted harness supplies delivery. The guest has no direct network route.
import assert from 'node:assert/strict';
import { hash } from 'node:crypto';
import { fingerprint, isolated } from './application-runtime.mjs';
import { firstPartyTask, imageName, pageSegment } from './first-party.mjs';
import { interactiveTarget, prepareInteractive } from '../../skills/a11yquest-playwright/scripts/interactive-actions.mjs';
import { observedContainers } from '../../skills/a11yquest-playwright/scripts/discovered.mjs';

export const virtual = 'https://field-station.example.org';
const byRole = (root, { role, name }) => root.getByRole(role, { name, exact: true });
const destination = 'All blog posts';
const control = { role: 'link', name: 'Blog' };
const step = {
  control, input: 'click', check: 'destination', presentation: 'text', navigation: { area: 'header' },
  scopePath: [{ role: 'banner', name: '' }, { role: 'navigation', name: 'Primary' }, { role: 'listitem', name: '' }],
};
const media = {
  document: 'text/html', script: 'application/javascript', stylesheet: 'text/css',
  image: 'image/webp', font: 'font/woff2', fetch: 'text/x-component',
};
const sha = bytes => hash('sha256', bytes);
const routerPath = /^\/(?:blog(?:\/[a-z-]+)?|stats|outreach|shop)?$/;
// Only the original capture comparison uses its frozen counts. The
// on-demand guest instead requires each independently predicted key.
const homeCount = 27, total = 31;
const image = /^\/_next\/image\?url=%2Fassets%2Fimages%2Fgallery%2F(?:city-deluge|supercell-plains|mountain-lightning)\.png&w=1080&q=75$/;

// Never map an address to a local path. Pin the full query and the router
// headers which select distinct representations of the same resource.
function identify(request, page, origin, task) {
  const url = new URL(request.url());
  const type = request.resourceType();
  const headers = request.headers();
  const path = url.pathname + url.search;
  assert.equal(origin + path, request.url());
  assert.equal(request.frame(), page.mainFrame());
  assert.equal(request.method(), 'GET');
  assert.equal(request.postDataBuffer(), null);
  assert(!request.redirectedFrom() && !headers.authorization && !headers.cookie && !headers['next-action']);
  assert.equal(request.isNavigationRequest(), type === 'document');
  const source = type === 'document' ? '/' : new URL(page.url()).pathname;
  if (source === (task?.path ?? '/blog')) assert.equal(type, 'fetch');
  const identity = { source, path, type };
  if (type === 'document') assert.equal(path, '/');
  else if (type === 'fetch') {
    if (!task) {
      assert.equal(url.pathname.startsWith('/blog/'), source === '/blog');
      assert(routerPath.test(url.pathname));
    }
    assert(/^\?_rsc=[\w-]{16}$/.test(url.search));
    assert.equal(headers.rsc, '1');
    assert.equal(headers['next-router-prefetch'], '1');
    assert.equal(headers['next-url'], source);
    assert(!headers['next-router-state-tree']);
    const segment = headers['next-router-segment-prefetch'];
    const expected = task ? pageSegment(source, url.pathname)
      : url.pathname.startsWith('/blog/') ? '/blog/$d$slug/__PAGE__'
      : url.pathname === '/' ? '/__PAGE__' : url.pathname + '/__PAGE__';
    assert(segment === '/_tree' || segment === expected);
    identity.segment = segment;
  } else if (type === 'image') {
    if (task) imageName(path);
    else assert(image.test(path));
  }
  else if (type === 'font') assert(/^\/_next\/static\/media\/[\w.-]+\.woff2$/.test(path));
  else {
    assert(['script', 'stylesheet'].includes(type));
    assert(/^\/_next\/static\/chunks\/[\w-]+\.(js|css)$/.test(path));
    assert.equal(path.endsWith('.js'), type === 'script');
  }
  return identity;
}

export function validate({ request, headers, data }) {
  const type = request.type;
  assert(Object.hasOwn(media, type));
  assert.equal(headers['content-type'].split(';')[0].toLowerCase(), media[type]);
  assert(Object.keys(headers).every(key => ['content-type', 'x-nextjs-prerender', 'x-nextjs-postponed',
    'content-security-policy', 'content-disposition', 'x-content-type-options', 'vary', 'cache-control'].includes(key)));
  assert(Object.values(headers).every(value => /^[ -~]{1,2048}$/.test(value)));
  const bytes = Buffer.from(data, 'base64');
  assert(bytes.length > 0 && bytes.length <= 2 * 1024 ** 2 && bytes.toString('base64') === data);
  return bytes;
}

// Wait for completion of the measured build's actual requests, including
// the deliberate external refusal. A timer or idle page cannot supply proof.
async function monitor(page, origin, external, { capture, deliver, arrive, cancel, predict, confirm, task, witness }) {
  const path = task?.path ?? '/blog';
  const context = page.context();
  const reads = new Map(), finished = new Set(), captured = [];
  const home = Promise.withResolvers(), blog = Promise.withResolvers();
  const seen = new Set(), delivered = new Set();
  let required, gate = Promise.withResolvers();
  let refused, blocked = Boolean(task && external === null), failure, armed = false, current, transitions = 0;
  let startup = 0, homeFrames = 0;
  const stop = reason => {
    if (failure) return;
    failure = Error(reason);
    gate.resolve();
    cancel?.();
    home.resolve();
    blog.resolve();
  };
  const check = () => { if (failure) throw failure; };
  function complete() {
    if (!blocked || finished.size !== seen.size || delivered.size !== seen.size) return false;
    if (!predict) return finished.size === (armed ? total : homeCount);
    return required && required.isSubsetOf(delivered) && seen.isSubsetOf(required);
  }
  function progress() {
    if (complete()) (armed ? blog : home).resolve();
  }
  for (const event of ['dialog', 'download', 'worker', 'frameattached', 'crash', 'pageerror']) {
    page.on(event, () => stop('Unexpected ' + event));
  }
  context.on('page', other => { if (other !== page) stop('Unexpected window'); });
  await context.routeWebSocket('**/*', socket => {
    stop('Socket blocked');
    return socket.close().catch(() => {});
  });
  context.on('requestfailed', request => {
    if (request !== refused || blocked || !request.failure()?.errorText.startsWith('net::ERR_BLOCKED_BY_CLIENT')) {
      return stop('Unexpected request failure');
    }
    blocked = true;
    progress();
  });
  context.on('requestfinished', request => {
    const identity = reads.get(request);
    if (!identity || finished.has(request)) return stop('Missing delivery');
    finished.add(request);
    if (capture) {
      captured.push(capture(request, identity).catch(() => stop('Unverified response ' + identity.type)));
    }
    progress();
  });
  page.on('framenavigated', frame => {
    const matches = armed ? current === origin + '/' && frame.url() === origin + path
      : frame.url() === origin + '/' && ++homeFrames <= 2;
    if (frame !== page.mainFrame() || !matches) stop('Unexpected frame');
    current = frame.url();
  });
  const session = await context.newCDPSession(page);
  await session.send('Page.enable');
  session.on('Page.frameRequestedNavigation', () => stop('Unexpected document navigation'));
  session.on('Page.navigatedWithinDocument', event => {
    // The router initializes history once at the existing address.
    const matches = armed ? event.url === origin + path && ++transitions === 1
      : event.url === origin + '/' && ++startup === 1;
    if (event.navigationType !== 'historyApi' || !matches) return stop('Unexpected history transition');
    if (armed && !failure) {
      try { arrive?.(); } catch { stop('Unverified arrival'); }
    }
  });
  await context.route('**/*', async route => {
    const request = route.request();
    try {
      check();
      if (!refused && !armed && request.resourceType() === 'script' && request.method() === 'GET' &&
          request.postDataBuffer() === null && request.frame() === page.mainFrame() && sha(request.url()) === external) {
        refused = request;
        return await route.abort('blockedbyclient');
      }
      const identity = identify(request, page, origin, task);
      const key = fingerprint(identity);
      assert.equal(identity.source, armed ? path : '/');
      assert(!seen.has(key) && seen.size < (predict ? 64 : armed ? total : homeCount));
      seen.add(key);
      reads.set(request, identity);
      // The offline witness has no arrival responses. Keep its single
      // expected prefetch paused until the disconnected browser closes.
      if (armed && witness) {
        assert.equal(key, witness.hold);
        blog.resolve();
        return;
      }
      if (predict && identity.type === 'fetch') await gate.promise;
      check();
      if (required && !required.has(key)) {
        stop('Unpredicted resource');
        return await route.abort();
      }
      await deliver(route, key, identity);
      delivered.add(key);
      progress();
    } catch {
      stop('Refused ' + request.resourceType());
      await route.abort().catch(() => {});
    }
  });
  return {
    check,
    async observe() {
      check();
      assert(armed && witness && transitions === 1);
      const proof = await witness.observe(session);
      check();
      return proof;
    },
    async beforeAction() {
      if (confirm) await confirm(session, false);
      check();
    },
    arm() {
      check();
      assert(!armed && current === origin + '/' && complete());
      armed = true;
      required = undefined;
      gate = Promise.withResolvers();
    },
    async settle() {
      const timeout = AbortSignal.timeout(5000);
      timeout.onabort = () => stop('Incomplete delivery');
      const done = (armed ? blog : home).promise;
      try {
        if (armed && witness) {
          await done;
          check();
          assert.equal(transitions, 1);
          assert.equal(current, origin + path);
          assert.deepEqual(seen.difference(delivered), new Set([witness.hold]));
          return;
        }
        if (predict) {
          const keys = await Promise.race([predict(session, armed), done]);
          check();
          // The router experiment extends its own set synchronously before
          // releasing each verified parent response to the browser.
          required = keys instanceof Set ? keys : new Set(keys);
          assert(required.size && (keys instanceof Set || required.size === keys.length) && required.size <= 64);
          if (!seen.isSubsetOf(required)) stop('Unpredicted resource');
          check();
          gate.resolve();
          progress();
        }
        await done;
      } catch (error) {
        check();
        stop(error.message === 'Insufficient public evidence' ? error.message : 'Incomplete prediction');
        throw error;
      } finally { timeout.onabort = null; }
      check();
      assert(complete());
      assert.equal(finished.size, reads.size);
      assert.equal(startup, 1);
      assert.equal(homeFrames, 2);
      assert.equal(transitions, armed ? 1 : 0);
      await Promise.all(captured);
      check();
    },
    async close() {
      if (confirm) await confirm(session, true);
      check();
      assert(complete());
      await context.close();
      check();
      assert(complete());
      assert.equal(current, origin + path);
      assert.equal(transitions, 1);
      return (await Promise.all(captured)).sort((a, b) => fingerprint(a.request).localeCompare(fingerprint(b.request)));
    },
  };
}

async function view(page, task) {
  const selector = (task && !task.header ? '' : 'header nav ') + 'a[href="' + (task?.path ?? '/blog') + '"]';
  const sample = await page.evaluate(async selector => {
    await document.fonts.ready;
    await Promise.all([...document.images].map(img => img.decode()));
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const link = document.querySelector(selector);
    function paint(element) {
      if (!element) return null;
      const style = getComputedStyle(element);
      const { x, y, width, height } = element.getBoundingClientRect();
      return {
        box: [x, y, width, height].map(Math.round),
        face: [style.fontFamily, style.fontSize, style.fontWeight, style.lineHeight],
        paint: [style.color, style.backgroundColor, style.display, style.visibility, style.opacity],
        outline: [style.outline, style.outlineOffset],
      };
    }
    return {
      clientWidth: document.documentElement.clientWidth, title: document.title, theme: document.documentElement.dataset.theme,
      images: [...document.images].map(img => [img.naturalWidth, img.naturalHeight]),
      fonts: [...document.fonts].filter(font => font.status === 'loaded').map(font => font.family).sort(),
      mainHeading: document.querySelector('h1')?.innerText,
      link: paint(link), heading: paint(document.querySelector('h1')), banner: paint(document.querySelector('header')),
      current: link?.getAttribute('aria-current'), focus: document.activeElement === link,
      focusVisible: link?.matches(':focus-visible'), active: document.activeElement.localName,
    };
  }, selector);
  if (!task) assert(sample.link && sample.heading && sample.banner);
  const session = await page.context().newCDPSession(page);
  try {
    await session.send('DOM.enable');
    await session.send('CSS.enable');
    const { root } = await session.send('DOM.getDocument');
    for (const [part, query] of [['link', selector], ['heading', 'h1']]) {
      if (!sample[part]) continue;
      const { nodeId } = await session.send('DOM.querySelector', { nodeId: root.nodeId, selector: query });
      const { fonts } = await session.send('CSS.getPlatformFontsForNode', { nodeId });
      sample[part].rendered = fonts.map(item => item.familyName).sort();
      assert(fonts.length);
    }
  } finally { await session.detach(); }
  return sample;
}

// Derive the actual landmark chain, then use the normal candidate,
// scope and pinned-element checks again before acting.
async function requestedLink(page, task) {
  const paths = [];
  function collect(nodes, within) {
    for (const node of nodes) {
      if (typeof node === 'string') continue;
      const { role, name = '' } = node;
      if (role === 'link' && name === task.label) paths.push(within);
      if (node.children) collect(node.children, observedContainers.includes(role) ? [...within, { role, name }] : within);
    }
  }
  collect(await page.ariaSnapshotJSON({ timeout: 3000 }), []);
  assert.equal(paths.length, 1);
  return { ...step, control: { role: 'link', name: task.label }, scopePath: paths[0],
    navigation: { area: task.header ? 'header' : 'page' } };
}

export async function measure(page, origin, external, input, policy) {
  assert(['keyboard', 'click'].includes(input));
  const { task } = policy;
  const path = task?.path ?? '/blog', heading = task?.heading ?? destination;
  const guard = await monitor(page, origin, external, policy);
  try {
    page.setDefaultTimeout(5000);
    await page.goto(origin + '/');
    await guard.settle();
    const action = { ...(task ? await requestedLink(page, task) : step), url: origin + path };
    const target = await interactiveTarget(page, action, byRole, observedContainers);
    const home = await view(page, task);
    assert(home.link);
    const tabs = [];
    if (input === 'keyboard') {
      for (let i = 0; i < 12; i++) {
        guard.check();
        await page.keyboard.press('Tab');
        const active = await page.evaluate(() => {
          const el = document.activeElement;
          return { tag: el.localName, path: el.getAttribute('href'), visible: el.matches(':focus-visible') };
        });
        const [node] = await page.locator(':focus').ariaSnapshotJSON({ timeout: 1000 });
        tabs.push({ ...active, role: node.role, name: node.name });
        if (await target.evaluate(el => el === document.activeElement)) break;
      }
    }
    await guard.beforeAction();
    const before = await view(page, task);
    assert.equal(before.focus, input === 'keyboard');
    const pinned = await prepareInteractive(page, target, action);
    const click = [{ trusted: true, detail: input === 'keyboard' ? 0 : 1 }];
    const witness = await target.evaluateHandle((link, keyboard) => {
      if (keyboard && link !== document.activeElement) throw Error('Focus moved');
      const clicks = [];
      link.addEventListener('click', event => clicks.push({ trusted: event.isTrusted, detail: event.detail }), true);
      return clicks;
    }, input === 'keyboard');
    try {
      guard.arm();
      if (input === 'keyboard') await page.keyboard.press('Enter');
      else await pinned.act();
      await page.waitForURL(origin + path);
      await page.getByRole('heading', { name: heading, exact: true, level: 1 }).waitFor();
      if (policy.clientReturn) {
        assert.equal(page.url(), origin + path);
        assert.deepEqual(await witness.jsonValue(), click);
      }
      await guard.settle();
      assert.equal(await page.getByRole('heading', { level: 1 }).count(), 1);
      assert.equal(page.url(), origin + path);
      assert.deepEqual(await witness.jsonValue(), click);
    } finally { await witness.dispose(); await pinned.dispose(); }
    if (policy.witness) return guard.observe();
    const after = await view(page, task);
    if (!task || task.header || after.link) assert.equal(after.current, 'page');
    assert.equal(after.mainHeading, heading);
    assert.equal(page.url(), origin + path);
    const responses = await guard.close();
    return { responses, evidence: { input, home, tabs, before, after, ...(task && { scope: action.scopePath }) } };
  } catch (error) {
    guard.check();
    throw error;
  }
}

export function comparisonPlan(inventory, input) {
  assert(['keyboard', 'click'].includes(input));
  if (inventory.task) {
    const { label, header, heading, path } = firstPartyTask(inventory.task);
    return { start: '/', control: { role: 'link', name: label }, scope: header ? 'header' : 'page',
      input, destination: heading, path, digest: fingerprint(inventory) };
  }
  return { start: '/', control, scope: step.scopePath, input, destination, path: '/blog', digest: fingerprint(inventory) };
}

export async function compareGuest(chromium, inventory, plan, hideScrollbars = false) {
  assert.deepEqual(comparisonPlan(inventory, plan.input), plan);
  assert.equal(inventory.responses.length, total);
  const files = new Map();
  let bytes = 0;
  for (const row of inventory.responses) {
    const body = validate(row);
    bytes += body.length;
    assert(bytes <= 12 * 1024 ** 2);
    files.set(fingerprint(row.request), { headers: row.headers, body });
  }
  assert.equal(files.size, total);
  const result = await isolated(chromium, false, async (context, page) => {
    if (hideScrollbars) {
      const session = await context.newCDPSession(page);
      await session.send('Emulation.setScrollbarsHidden', { hidden: true });
    }
    return measure(page, virtual, inventory.external, plan.input, {
      async deliver(route, key) {
        const file = files.get(key);
        assert(file);
        await route.fulfill({ status: 200, headers: file.headers, body: file.body });
      },
    });
  });
  return result.evidence;
}
