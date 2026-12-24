// #253. Read-only comparison against #251. These measurements never supply
// navigation targets, script permissions, approvals or replay evidence.
import { chromium } from '../ilts-04/node_modules/@playwright/test/index.mjs';
import { digest } from './deployed-assets.mjs';
import { routerPage, routerPrediction } from './router-page.mjs';

// Use a separate offline, script-disabled page. Never attach the template
// to the document. A text match is not an accessible name or a live control.
async function headerMarkup(parser, bytes, label, refusedPath) {
  const html = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  return parser.evaluate(({ html, label, refusedPath }) => {
    const template = document.createElement('template');
    template.innerHTML = html;
    const root = template.content;
    const anchors = [...root.querySelectorAll('header nav a[href]')];
    const matches = anchors.filter(a => a.textContent.trim().replace(/\s+/g, ' ') === label);
    const href = matches.length === 1 ? matches[0].getAttribute('href') : null;
    const scripts = [...root.querySelectorAll('script:not([src])')].map(s => s.textContent)
      .filter(s => s.startsWith('self.__next_f.push('));
    const rows = [];
    for (const script of scripts) {
      try {
        if (!script.endsWith(')')) continue;
        const pair = JSON.parse(script.slice('self.__next_f.push('.length, -1));
        if (Array.isArray(pair) && pair.length === 2 && pair[0] === 1 && typeof pair[1] === 'string') rows.push(pair[1]);
      } catch { /* A missing or malformed record cannot count as a match. */ }
    }
    const payload = rows.join('');
    return {
      links: [...root.querySelectorAll('a[href^="/"]')].map(a => a.getAttribute('href')),
      scripts,
      headerLinks: anchors.length, textMatches: matches.length,
      simplePath: !!href && /^\/[a-z]{1,31}$/.test(href),
      pushes: scripts.length, textRecords: rows.length,
      recordBounds: scripts.length > 0 && scripts.length <= 16 && rows.length === scripts.length &&
        scripts.every(s => s.length <= 65536) && payload.length <= 65536,
      // Literal mentions are clues only. They may belong to unrelated data.
      pathMention: href ? payload.includes(JSON.stringify(href)) : undefined,
      refusedPathMention: refusedPath ? payload.includes(refusedPath) : undefined,
      refusedInImport: refusedPath ? payload.split('\n').some(line =>
        /^[0-9a-f]+:I\[/.test(line) && line.includes(refusedPath)) : undefined,
    };
  }, { html, label, refusedPath });
}

// Capture a point in time only. Ask for events on the unique matching DOM
// address separately from the role observation. Do not invoke a handler.
async function listeners(session, href) {
  const { root } = await session.send('DOM.getDocument', { depth: 0 });
  const { nodeIds } = await session.send('DOM.querySelectorAll', {
    nodeId: root.nodeId, selector: 'header nav a[href]',
  });
  if (!nodeIds.length || nodeIds.length > 64) return;
  const matches = [];
  for (const nodeId of nodeIds) {
    const { attributes } = await session.send('DOM.getAttributes', { nodeId });
    if (attributes.some((name, i) => i % 2 === 0 && name === 'href' && attributes[i + 1] === href)) matches.push(nodeId);
  }
  if (matches.length !== 1) return;
  const objectGroup = 'header-sample';
  try {
    const { object } = await session.send('DOM.resolveNode', { nodeId: matches[0], objectGroup });
    const result = await session.send('DOMDebugger.getEventListeners', { objectId: object.objectId, depth: 1 });
    return result.listeners.filter(event => event.type === 'click').length;
  } finally {
    await session.send('Runtime.releaseObjectGroup', { objectGroup });
  }
}

// The caller starts this at DOMContentLoaded, without holding the page
// open. If the guard closes first, leave unfinished measurements unknown.
async function headerSample(page, session, frame, source, label, stopped) {
  const sample = {};
  let observed;
  const current = () => !stopped.aborted && page.url() === source;
  const target = page.getByRole('banner').getByRole('navigation').getByRole('link', { name: label, exact: true });
  async function role() {
    const count = await target.count();
    if (!current()) return;
    sample.roleMatches = count;
    if (count !== 1) return;
    const visible = await target.isVisible();
    if (!current()) return;
    sample.visible = visible;
    const href = await target.getAttribute('href', { timeout: 500 });
    if (!href || !current()) return;
    const direct = await listeners(session, href);
    if (current() && direct !== undefined) sample.directClicks = direct;
  }
  async function router() {
    const view = await routerPage(session, frame, source, true);
    if (!current()) return;
    observed = view;
  }
  const results = await Promise.allSettled([role(), router()]);
  sample.incomplete = results.some(r => r.status === 'rejected') ||
    sample.roleMatches === undefined || !observed ||
    (sample.roleMatches === 1 && sample.directClicks === undefined);
  return { sample, observed };
}

// Evaluation copies only. Keep the original script decisions and immediate
// shutdown, including when a sample is still pending. Scope ends at step one.
export function headerTrial(insert, edit) {
  edit('web/interaction.mjs', '  if (previous?.value !== undefined) await verifyValue(page, previous);',
    "  if (previous || step.navigation?.area !== 'header' || step.input !== 'click') throw Error('Trial limit');");
  insert('interactive', "/* dependency */  page.once('close', () => initiators?.clear());",
    "  process.emit('trial-header', page, auditSession, stopped);");
  insert('interactive', '/* author */    counts.scriptSourceRule = rule;',
    "    process.emit('trial-withheld', url);");
  insert('interactive', '      await route.fulfill({ status: 200, ...response });',
    "      if (kind === 'document') process.emit('trial-document', target.href, response.body);");
}

export function watchHeader(t, label) {
  let document, path, pending, received = false;
  const capture = (url, bytes) => { document = { url, bytes }; };
  const withheld = url => { path = URL.parse(url)?.pathname; };
  function attach(page, session, stopped) {
    let frame;
    session.on('Network.responseReceived', event => {
      if (event.type === 'Document' && event.response.status === 200 && event.response.url === document?.url) {
        received = true;
        frame = event.frameId;
      }
    });
    page.once('domcontentloaded', () => {
      if (frame && !stopped.aborted && page.url() === document.url) {
        pending = headerSample(page, session, frame, document.url, label, stopped)
          .catch(() => ({ sample: { incomplete: true } }));
      }
    });
  }
  for (const [event, listener] of [['trial-header', attach], ['trial-document', capture], ['trial-withheld', withheld]]) {
    process.once(event, listener);
    t.after(() => process.off(event, listener));
  }
  return async () => {
    const { sample: live, observed } = await pending ?? {};
    if (!received) return { received };
    const browser = await chromium.launch();
    try {
      const parser = await browser.newPage({ javaScriptEnabled: false, offline: true,
        acceptDownloads: false, serviceWorkers: 'block' });
      await parser.context().route('**/*', route => route.abort());
      const { links, scripts, ...markup } = await headerMarkup(parser, document.bytes, label, path);
      markup.relativeLinks = links.length;
      if (observed) {
        live.visibleLinks = observed.links.length;
        live.samePayload = digest(JSON.stringify(scripts)) === digest(JSON.stringify(observed.scripts));
        try {
          const urls = links.map(link => new URL(link, document.url).href);
          live.sameLinks = urls.length === observed.links.length && urls.every((url, i) => url === observed.links[i]);
          routerPrediction(observed, urls.map(digest), digest);
          live.routerShape = true;
        } catch { live.routerShape = false; }
      }
      return { received, markup, live };
    } finally { await browser.close(); }
  };
}
