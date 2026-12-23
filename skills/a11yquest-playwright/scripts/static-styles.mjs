import { hash } from 'node:crypto';
import { diagnoseScriptSource } from './script-source-diagnostic.mjs';
import { publicAddress } from './public-guest.mjs';
import { operatorStyle } from './operator-style.mjs';

// Embedded in the standalone test too. A URL parser alone accepts arbitrary
// parameters, duplicates and encodings. Check the exact spelling before DNS.
export function versionedStyle(input) {
  if (input.length > 2048) return;
  const url = URL.parse(input);
  if (!url || !/\.css$/i.test(url.pathname) || url.href !== input ||
      !/^\?(?:v|ver|version)=(?:0|[1-9]\d{0,2})(?:\.(?:0|[1-9]\d{0,2})){0,2}$/.test(url.search)) return;
  // Reuse all document address checks, including credentials and sensitive
  // paths. Keep the original URL for dispatch, including the query bytes.
  const base = input.slice(0, input.indexOf('?'));
  try {
    if (publicAddress(base).href + url.search === input) return url;
  } catch {}
}

// Use Chromium's HTML parser on the response, never the live page's mutable
// DOM. Offline, scriptless and isolated even on the second or later document.
async function declaredStyles(page, document, signal) {
  signal.throwIfAborted();
  const parser = await page.context().browser().newPage({
    javaScriptEnabled: false, offline: true, serviceWorkers: 'block', acceptDownloads: false,
  });
  const close = () => parser.close().catch(() => {});
  signal.addEventListener('abort', close, { once: true });
  try {
    signal.throwIfAborted();
    const links = await parser.evaluate(html => {
      const template = window.document.createElement('template');
      template.innerHTML = html;
/* scriptFile */      const scripts = Array.from(template.content.querySelectorAll('script[src]:not([nomodule])'))
/* scriptFile */        .filter(el => el instanceof HTMLScriptElement && !el.closest('noscript') && !el.hasAttribute('language') &&
/* scriptFile */          /^(?:module|(?:text|application)\/(?:javascript|ecmascript)|application\/x-javascript)?$/i.test(el.type))
/* scriptFile */        .map(el => el.getAttribute('src')).filter(Boolean);
      const styles = Array.from(template.content.querySelectorAll('link[rel="stylesheet" i][href]:not([disabled])'),
        el => el.closest('noscript') ? '' : el.getAttribute('href'));
/* dependency */      // Inspect the same inert parse, including inactive template contents.
/* dependency */      const declarations = [];
/* dependency */      const roots = [template.content];
/* dependency */      for (const root of roots) {
/* dependency */        for (const el of root.querySelectorAll('template,script[src]')) {
/* dependency */          if (el instanceof HTMLTemplateElement) roots.push(el.content);
/* dependency */          else if (el.hasAttribute('src')) declarations.push(el.getAttribute('src'));
/* dependency */        }
/* dependency */      }
/* dependency */      const preloads = Array.from(template.content.querySelectorAll(
/* dependency */        'link[rel~="preload" i][as="script" i][href],link[rel~="modulepreload" i][href]'))
/* dependency */        .filter(el => el instanceof HTMLLinkElement && !el.closest('noscript'))
/* dependency */        .map(el => el.getAttribute('href'));
/* dependency */      if (declarations.length || preloads.length) return { styles, scripts, declarations, preloads };
/* scriptFile */      return { styles, scripts };
    }, new TextDecoder('utf-8', { fatal: true }).decode(document.body));
    const addresses = links => new Set(links.filter(href => href.length <= 2048 &&
      !/[\s\\#%]/.test(href) && !/(?:^|\/)\.{1,2}\//.test(href))
      .map(href => URL.parse(href, document.url)?.href));
/* scriptFile */    document.scripts = addresses(links.scripts);
/* dependency */    document.scriptHints = { scripts: links.scripts, declarations: links.declarations ?? [], preloads: links.preloads ?? [] };
/* scriptFile */    return addresses(links.styles);
  } finally {
    signal.removeEventListener('abort', close);
    await close();
  }
}

export function stylesheetPolicy(page, signal, requireScope) {
  // Keep only address and content digests in the reviewed script. Sort
  // independent loads for deterministic replay and reset at every navigation.
  const pins = [];
  let current, expected;
/* rules */  let inventory;
/* rules */  const listed = input => (expected
/* rules */    ? current?.reviewed && Object.hasOwn(current.reviewed, hash('sha256', input))
/* rules */    : inventory?.has(input)) && operatorStyle(input);
  const check = (ok, reason = 'styleChanged') => requireScope(ok, reason, 'stylesheet');
  return {
    pins,
/* rules */    listed,
/* rules */    configure(entries) { inventory = entries; },
    expect(reviewed) { expected = reviewed; },
/* inline */    async declared(input) {
/* inline */      const doc = current;
/* inline */      check(doc && !doc.sealed, 'styleSource');
/* inline */      doc.links ??= declaredStyles(page, doc, signal);
/* inline */      check((await doc.links).delete(input), 'styleSource');
/* inline */      signal.throwIfAborted();
/* inline */    },
/* scriptFile */    async declaredScript(input) {
/* scriptFile */      const doc = current;
/* author */      try {
/* scriptFile */      requireScope(doc && !doc.sealed, 'scriptSource', 'script');
/* author */      } catch (error) {
/* author */        this.onScriptStop?.(doc ? 'late' : 'noDocument');
/* author */        throw error;
/* author */      }
/* scriptFile */      doc.links ??= declaredStyles(page, doc, signal);
/* scriptFile */      await doc.links;
/* scriptFile */      signal.throwIfAborted();
/* dependency */      if (doc === current && !doc.sealed && !doc.imported && !doc.scripts.has(input) &&
/* dependency */          diagnoseScriptSource(doc, current, input) === 'missing') {
/* dependency */        const proof = this.directImport?.(doc, input);
/* dependency */        if (proof) {
/* dependency */          doc.imported = true;
/* dependency */          return proof;
/* dependency */        }
/* dependency */      }
/* author */      try {
/* scriptFile */      requireScope(doc === current && !doc.sealed && doc.scripts.delete(input), 'scriptSource', 'script');
/* author */      } catch (error) {
/* author */        this.onScriptStop?.(diagnoseScriptSource(doc, current, input), input);
/* author */        throw error;
/* author */      }
/* dependency */      (doc.usedScripts ??= new Set()).add(input);
/* scriptFile */    },
    document(url, body) {
      check(!current || current.sealed);
      const files = {};
      current = { url, body, files, reviewed: expected?.[pins.length], pending: 0 };
      check(!expected || current.reviewed);
      pins.push(files);
    },
/* omit */
    // Never silently downgrade a configured resource or an approved fetch.
    // A withheld address can only be blocked again on this same document.
    async withhold(input) {
      const doc = current;
/* rules */      check(!inventory?.size, 'stylePath');
      check(doc && !doc.sealed, 'styleSource');
      const key = hash('sha256', input);
      check(!doc.reviewed || doc.reviewed[key] === 'withheld');
      check(!Object.hasOwn(doc.files, key), 'styleSource');
      doc.files[key] = 'withheld';
      doc.pending++;
      doc.links ??= declaredStyles(page, doc, signal);
      check((await doc.links).delete(input), 'styleSource');
      signal.throwIfAborted();
      doc.pending--;
    },
/* end omit */
    async authorize(input) {
      const url = versionedStyle(input) || listed(input);
      const doc = current;
      check(url, 'query');
      check(doc && !doc.sealed, 'styleSource');
      const key = hash('sha256', input);
      check(!doc.reviewed || Object.hasOwn(doc.reviewed, key));
/* omit */
      check(doc.reviewed?.[key] !== 'withheld');
/* end omit */
      check(!Object.hasOwn(doc.files, key), 'query');
      doc.files[key] = null;
      doc.pending++;
      doc.links ??= declaredStyles(page, doc, signal);
      check((await doc.links).delete(input), 'styleSource');
      signal.throwIfAborted();
      return url;
    },
    loaded(url, body) {
      const key = hash('sha256', url.href);
      const value = hash('sha256', body);
/* rules */      if (inventory?.has(url.href)) check(inventory.get(url.href) === value);
      check(!current.reviewed || current.reviewed[key] === value);
      current.files[key] = value;
      current.pending--;
    },
    confirm() {
      check(current && !current.pending);
      if (current.sealed) return;
      if (current.reviewed) check(Object.keys(current.files).length === Object.keys(current.reviewed).length);
      pins[pins.length - 1] = Object.fromEntries(Object.entries(current.files).sort());
      current.sealed = true;
      current.body = current.links = undefined;
/* scriptFile */      current.scripts = undefined;
/* dependency */      current.scriptHints = current.usedScripts = undefined;
    },
  };
}
