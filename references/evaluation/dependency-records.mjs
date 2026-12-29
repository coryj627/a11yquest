// #257 compares original bytes after shutdown. #380 also reads trusted
// deployment segments offline. Never fetch a resource or run a bundle here.
import { createRequire } from 'node:module';
import { publicAddress } from '../../skills/a11yquest-playwright/scripts/public-guest.mjs';
import { chunkRegistration } from './public-navigation.mjs';

const parser = createRequire(new URL('../ilts-04/package.json', import.meta.url));
const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
const path = /^\/_next\/static\/(?:[\w-]+\/)?chunks\/[\w~-]+\.js$/;
const id = '(?:0|[1-9a-f][0-9a-f]{0,7})';
const reference = new RegExp('^\\$(' + id + ')$');

function check(ok) {
  if (!ok) throw Error('Unsupported dependency records');
}

// #249's small menu reader assumes one line per row. A length-framed text
// value can contain newlines and entire apparent imports. Count UTF-8 bytes
// before interpreting the next header, including across split pushes.
function imports(scripts) {
  const prefix = 'self.__next_f.push(';
  check(scripts.length >= 2 && scripts.length <= 65 &&
    scripts[0] === '(self.__next_f=self.__next_f||[]).push([0])');
  const text = scripts.slice(1).map(body => {
    check(body.startsWith(prefix) && body.endsWith(')'));
    const pair = JSON.parse(body.slice(prefix.length, -1));
    check(Array.isArray(pair) && pair.length === 2 && pair[0] === 1 && typeof pair[1] === 'string');
    return pair[1];
  }).join('');
  return records(text);
}

function records(text, segment = false) {
  check(text.isWellFormed() && Buffer.byteLength(text) <= 1024 * 1024);
  const bytes = Buffer.from(text);
  const rows = new Map(), entries = [], open = new Set(), values = new Set();
  const header = new RegExp('^(' + id + '):');
  let offset = 0, count = 0;
  while (offset < bytes.length) {
    check(++count <= 4096);
    const start = bytes.toString('latin1', offset, offset + 20);
    if (start.startsWith(':HL[')) {
      const end = bytes.indexOf(10, offset);
      check(end > offset && Array.isArray(JSON.parse(decoder.decode(bytes.subarray(offset + 3, end)))));
      offset = end + 1;
      continue;
    }
    const match = header.exec(start);
    check(match);
    const key = match[1];
    offset += match[0].length;
    if (bytes[offset] === 84) { // T<hex byte count>,<opaque text>
      const size = /^T([0-9a-f]{1,6}),/.exec(start.slice(match[0].length));
      check(size && !rows.has(key));
      offset += size[0].length;
      const end = offset + Number.parseInt(size[1], 16);
      check(end <= bytes.length);
      decoder.decode(bytes.subarray(offset, end));
      rows.set(key, null);
      offset = end;
      continue;
    }
    const end = bytes.indexOf(10, offset);
    check(end > offset);
    const line = decoder.decode(bytes.subarray(offset, end));
    offset = end + 1;
    if (line === 'C') {
      check(open.delete(key));
      continue;
    }
    // A deployed segment can stream a numeric lifetime before closing.
    // Never treat the stream as a chunk path or relax document parsing.
    if (segment && open.has(key)) {
      check(!values.has(key) && /^(0|[1-9][0-9]{0,8})$/.test(line));
      values.add(key);
      continue;
    }
    check(!rows.has(key));
    if (line === 'X') open.add(key);
    else if (line.startsWith('I[')) {
      const entry = JSON.parse(line.slice(1));
      // Never turn a rounded numeric spelling into an apparent module match.
      check(JSON.stringify(entry) === line.slice(1));
      entries.push(entry);
    } else {
      rows.set(key, JSON.parse(line));
      continue;
    }
    rows.set(key, null);
  }
  check(!open.size && rows.get('0') && typeof rows.get('0') === 'object' && !Array.isArray(rows.get('0')));
  return { rows, entries };
}

function resolveImports({ entries, rows }, target) {
  const modules = new Map(), chunks = new Set(), matching = new Set();
  let references = 0;
  for (const entry of entries) {
    const [key, files, name, flag] = entry;
    check((entry.length === 3 || (entry.length === 4 && flag === 1)) &&
      Number.isSafeInteger(key) && key > 0 && typeof name === 'string' && Array.isArray(files));
    references += files.length;
    check(references <= 8192);
    const paths = new Set();
    for (const file of files) {
      check(typeof file === 'string');
      const ref = reference.exec(file);
      const value = ref ? rows.get(ref[1]) : file;
      check(typeof value === 'string' && value.length <= 2048 && path.test(value) && !paths.has(value));
      paths.add(value);
      chunks.add(value);
    }
    const group = JSON.stringify([...paths]);
    check(!modules.has(key) || modules.get(key) === group);
    modules.set(key, group);
    if (paths.has(target)) matching.add(key);
  }
  return { modules, matching, chunks };
}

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
    check(target.origin === publicAddress(document.url).origin && path.test(target.pathname) &&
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
