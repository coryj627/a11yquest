// #365. Offline diagnostics only. No transport, live mode, control
// selection or permission. Never return HTML, text, addresses or file names.
import { activeDocument } from './active-coverage.mjs';
import { simpleDocument } from './withheld-guest.mjs';
import { restrictRequests } from '../../skills/a11yquest-playwright/scripts/network.mjs';

function inspect({ html, origin, simple, active }) {
  const root = new DOMParser().parseFromString(html, 'text/html');
  const count = selector => root.querySelectorAll(selector).length;
  const check = read => {
    try { read(); return 'parsed'; }
    catch (error) {
      const codes = ['elementLimit', 'rootAttributes', 'attributes', 'anchor', 'metadata', 'element',
        'fileLocation', 'fileContents', 'scriptAttributes', 'scriptMode', 'linkShape', 'fileLimit'];
      return codes.includes(error.message) ? error.message : 'unclassified';
    }
  };
  // Preserve the first gate. Run the file parser separately on the full
  // unmodified document so a markup rejection cannot hide another limit.
  const documentGate = check(() => simple(html, parsed => active(parsed, true)));
  const fileGate = check(() => active(root, true));
  const elements = count('*');
  if (elements > 512) return { documentGate, fileGate, elements };

  function files(selector, attribute) {
    const totals = { total: 0, local: 0, external: 0, other: 0, query: 0, outsideHead: 0 };
    for (const el of root.querySelectorAll(selector)) {
      totals.total++;
      if (el.parentElement !== root.head) totals.outsideHead++;
      const path = el.getAttribute(attribute);
      const url = path && URL.parse(path, origin);
      if (!url || url.protocol !== 'https:') totals.other++;
      else if (url.origin === origin) totals.local++;
      else totals.external++;
      if (url?.search) totals.query++;
    }
    return totals;
  }
  return {
    documentGate, fileGate, elements,
    rootLanguage: root.documentElement.hasAttribute('lang'),
    rootAttributes: root.documentElement.attributes.length,
    metadata: count('meta'), forms: count('form'), inlineStyles: count('style'),
    decoratedLinks: [...root.links].filter(el => el.attributes.length > 1).length,
    inlineScripts: count('script:not([src])'),
    scripts: files('script[src]', 'src'),
    styles: files('link[rel~="stylesheet" i]', 'href'),
    otherLinks: count('link:not([rel~="stylesheet" i])'),
    fileAttributes: {
      asyncScripts: count('script[async]'),
      extraScriptAttributes: [...root.scripts].filter(el => el.hasAttribute('src') &&
        el.attributes.length !== (el.defer ? 2 : 1)).length,
      extraStyleAttributes: [...root.querySelectorAll('link[rel~="stylesheet" i][href]')].filter(el =>
        el.attributes.length !== 2).length,
    },
    nonDeferredLocalScripts: [...root.scripts].filter(el => {
      const src = el.getAttribute('src');
      return src && !el.defer && URL.parse(src, origin)?.origin === origin;
    }).length,
  };
}

export async function assessDocument(browser, body, origin, signal) {
  signal.throwIfAborted();
  if (!Buffer.isBuffer(body) || body.length > 2 * 1024 * 1024) throw Error('Invalid document');
  const html = new TextDecoder('utf-8', { fatal: true }).decode(body);
  const parser = await browser.newPage({
    javaScriptEnabled: false, offline: true, serviceWorkers: 'block', acceptDownloads: false,
    storageState: { cookies: [], origins: [] },
  });
  const close = () => parser.close().catch(() => {});
  signal.addEventListener('abort', close, { once: true });
  try {
    signal.throwIfAborted();
    const counts = { blockedRequests: 0 };
    await restrictRequests(parser, null, counts);
    // Serialize only trusted project functions. Chromium receives the entire
    // untrusted document as a data argument in a fresh scriptless context.
    const simple = await parser.evaluateHandle('(' + simpleDocument + ')');
    const active = await parser.evaluateHandle('(' + activeDocument + ')');
    const report = await parser.evaluate(inspect, { html, origin, simple, active });
    signal.throwIfAborted();
    if (counts.blockedRequests || parser.url() !== 'about:blank') throw Error('Unexpected parser activity');
    return report;
  } finally {
    signal.removeEventListener('abort', close);
    await close();
  }
}
