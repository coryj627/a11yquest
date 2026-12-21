// Use Node's uncombined fields. An ordinary headers lookup alone can
// silently discard a duplicate. No disposition is ever forwarded.
export function inlineFileProblem({ headers, headersDistinct }, url) {
  const value = headers['content-disposition'];
  if (headers.refresh) return 'refresh';
  if (headers['content-encoding']) return 'encoding';
  if (typeof value !== 'string' || !value) return 'disposition';
/* named */  // Match one literal basename. MIME parameter maps can discard duplicates.
/* named */  const name = /^inline[ \t]*;[ \t]*filename[ \t]*=[ \t]*("?)([a-z0-9_-]+(?:\.[a-z0-9_-]+)*\.(?:css|m?js))\1$/i.exec(value);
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
