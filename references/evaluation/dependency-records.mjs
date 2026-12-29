// #257 compares original bytes after shutdown. #380 also reads trusted
// deployment segments offline. Never fetch a resource or run a bundle here.
import { createRequire } from 'node:module';
import { publicAddress } from '../../skills/a11yquest-playwright/scripts/public-guest.mjs';
import { chunkRegistration } from './public-navigation.mjs';
import { check, chunkPath, decoder, imports, records, resolveImports } from './router-records.mjs';

const parser = createRequire(new URL('../ilts-04/package.json', import.meta.url));
export function segmentChunks(bytes) {
  return resolveImports(records(decoder.decode(bytes), true)).chunks;
}

function compare(scripts, declarations, source, target) {
  const parsed = imports(scripts);
  const { modules, matching, chunks } = resolveImports(parsed, target.pathname);
  const declared = new Set(declarations);
  const report = {
    listed: matching.size > 0,
    imports: parsed.entries.length,
    modules: modules.size,
    chunks: chunks.size,
    alsoDeclared: [...chunks].filter(file => declared.has(file)).length,
    matchingModules: matching.size,
    literal: source.includes(target.pathname),
  };
  return { report, modules, matching };
}

// The caller supplies a separate script-disabled, offline parser. Keep
// response registration evidence independent, including when it is absent.
export async function dependencyReport(page, document, input, response) {
  try {
    const target = publicAddress(input);
    check(target.origin === publicAddress(document.url).origin && chunkPath.test(target.pathname) &&
      document.bytes.length <= 2 * 1024 * 1024);
    const source = decoder.decode(document.bytes);
    const { scripts, declarations } = await page.evaluate(html => {
      const template = window.document.createElement('template');
      template.innerHTML = html;
      const root = template.content;
      if (root.querySelector('base')) throw Error('Unsupported base');
      const scripts = [], declarations = [];
      for (const el of root.querySelectorAll('script')) {
        if (!(el instanceof HTMLScriptElement) || el.closest('noscript') || el.noModule ||
            el.hasAttribute('language') || !['', 'text/javascript', 'application/javascript', 'module'].includes(el.type)) continue;
        if (el.hasAttribute('src')) declarations.push(el.getAttribute('src'));
        else if (el.textContent.includes('__next_f')) {
          if (el.type === 'module') throw Error('Unsupported push');
          scripts.push(el.textContent);
        }
      }
      return { scripts, declarations };
    }, source);
    const { report, modules, matching } = compare(scripts, declarations, source, target);
    if (response) {
      report.registration = 'unknown';
      let found;
      try { found = chunkRegistration(response, parser, true); }
      catch { return report; }
      if (found?.modules.size) {
        report.registration = 'parsed';
        const keys = [...found.modules.keys()];
        report.registered = keys.length;
        report.knownIds = keys.filter(key => modules.has(key)).length;
        report.jointMatches = keys.filter(key => matching.has(key)).length;
      }
    }
    return report;
  } catch {
    return { listed: null };
  }
}
