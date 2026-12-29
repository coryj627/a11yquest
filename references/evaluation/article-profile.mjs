// #405. Diagnostic for an already loaded, script-disabled document.
// Never grant a read or return a URL, parameter, site text or parser error.
import { providerFile, inventory } from './article-dependencies.mjs';
import { resource } from './multipage-assets.mjs';

function category(path, kind, base) {
  const url = path && URL.parse(path, base);
  if (!url || url.protocol !== 'https:' || url.username || url.password || url.hash) return ['other', 'invalid'];
  const local = url.origin === new URL(base).origin;
  const group = (local ? 'local' : 'external') + (kind === 'script' ? 'Script' : 'Style');
  try {
    if (local) resource(path, kind, true);
    else providerFile(path, new URL(base).origin, kind);
    return [group, url.search ? 'version' : 'plain'];
  } catch {
    if (!(local ? path.startsWith('/') && !path.startsWith('//') : path.startsWith('https://'))) {
      return [group, 'addressForm'];
    }
    // Isolate the contribution of the query without accepting a rewritten address.
    if (path.includes('?')) {
      const clean = path.slice(0, path.indexOf('?'));
      try {
        if (local) resource(clean, kind, true);
        else providerFile(clean, new URL(base).origin, kind);
        return [group, 'query'];
      } catch { return [group, 'pathAndQuery']; }
    }
    return [group, 'path'];
  }
}

export async function profile(page, base) {
  const input = await page.locator('script[src],link[rel~="stylesheet" i]').evaluateAll(nodes => {
    if (nodes.length > 64) return null;
    return nodes.map(node => {
      const script = node.localName === 'script';
      const path = node.getAttribute(script ? 'src' : 'href');
      return [path.length <= 2048 ? path : '', script ? 'script' : 'stylesheet', node.parentElement === document.head];
    });
  });
  if (!input) return { declarations: 'overLimit' };
  const summary = { declarations: input.length, outsideHead: 0, shape: 'unsupported', counts: {} };
  for (const [path, kind, head] of input) {
    if (!head) summary.outsideHead++;
    const [group, reason] = category(path, kind, base);
    if (!head || !['plain', 'version'].includes(reason)) {
      summary.first ??= [group, head ? reason : 'outsideHead'];
    }
    const counts = summary.counts[group] ??= {};
    counts[reason] = (counts[reason] ?? 0) + 1;
  }
  if (!summary.outsideHead) {
    try {
      inventory(input, new URL(base).origin);
      summary.shape = 'candidate';
    } catch { /* Keep the failing declaration details private. */ }
  }
  return summary;
}
