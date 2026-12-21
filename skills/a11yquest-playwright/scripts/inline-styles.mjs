import { hash } from 'node:crypto';

// Use Node's uncombined fields. An ordinary headers lookup alone can
// silently discard a duplicate. No disposition is ever forwarded.
export function inlineStyleProblem({ headers, headersDistinct }, url) {
  const value = headers['content-disposition'];
  if (headers.refresh) return 'refresh';
  if (headers['content-encoding']) return 'encoding';
  if (typeof value !== 'string' || !value) return 'disposition';
/* named */  // Match one literal basename. MIME parameter maps can discard duplicates.
/* named */  const name = /^inline[ \t]*;[ \t]*filename[ \t]*=[ \t]*("?)([a-z0-9_-]+(?:\.[a-z0-9_-]+)*\.css)\1$/i.exec(value);
/* named */  if (name) {
/* named */    if (name[2].length > 128 || !url?.pathname.endsWith('/' + name[2])) return 'inlineNameMismatch';
/* named */  } else {
  if (/^inline\s*;/i.test(value)) return 'inlineParameters';
  if (!/^inline$/i.test(value)) return 'headers';
/* named */  }
  const disposition = headersDistinct?.['content-disposition'];
  if (!Array.isArray(disposition) || disposition.length !== 1 || disposition[0] !== value) return 'dispositionFields';
  const type = headersDistinct?.['content-type'];
  if (!Array.isArray(type) || type.length !== 1 || type[0] !== headers['content-type'] ||
      typeof type[0] !== 'string') return 'typeFields';
}

// We learn the disposition after dispatch. On a page that uses this
// exception bind every CSS response, so replay can check addresses first.
export function styleResponses(requireScope, counts, styles) {
  const pins = [];
  const check = ok => requireScope(ok, 'styleChanged', 'stylesheet');
  let current, expected;
  return {
    pins,
    expect(reviewed) { expected = reviewed; },
    document() {
      check(!current || current.sealed);
      const index = pins.length;
      check(!expected || index < expected.length);
      current = { index, reviewed: expected?.[index], files: {}, pending: 0 };
      pins.push(null);
    },
    request(url) {
      const doc = current;
      check(doc);
      const key = hash('sha256', url.href);
      if (doc.reviewed) check(Object.hasOwn(doc.reviewed, key));
      doc.duplicate ||= Object.hasOwn(doc.files, key);
      if (doc.reviewed || doc.inline) check(!doc.sealed && !doc.duplicate);
      doc.files[key] = null;
      doc.pending++;
      return async (inline, type, body, disposition) => {
        if (inline) {
          check(doc === current && !doc.sealed && !doc.duplicate && (!expected || doc.reviewed));
          doc.inline = true;
          // Parameterized sheets already passed the declaration check.
          if (!url.search) await styles.declared(url.href);
          check(doc === current && !doc.sealed);
          counts.inlineStyles = (counts.inlineStyles ?? 0) + 1;
        }
        const digest = hash('sha256', type.toLowerCase() + '\n' + hash('sha256', body));
        const value =
/* named */          inline && disposition.includes(';') ? 'inline:named:' + hash('sha256', digest + '\n' + disposition) :
          inline ? 'inline:' + digest : digest;
        if (doc.reviewed) check(doc.reviewed[key] === value);
        doc.files[key] = value;
        doc.pending--;
      };
    },
    confirm() {
      const doc = current;
      check(doc);
      if (doc.sealed) return;
      if (doc.reviewed) check(doc.inline && Object.keys(doc.files).length === Object.keys(doc.reviewed).length);
      if (doc.inline) {
        check(!doc.pending && !doc.duplicate);
        pins[doc.index] = Object.fromEntries(Object.entries(doc.files).sort());
      }
      doc.sealed = true;
    },
  };
}
