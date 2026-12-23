import { hash } from 'node:crypto';

// Also embedded in new interactive replays. Match the existing UTF-8
// parameter rule without adding any other compatibility aliases.
export const legacyScript = /^application\/x-javascript(?:\s*;\s*charset=utf-8)?$/i;

export function scriptChecks(requireScope, counts) {
  const pins = [];
  let current, expected;
  const check = ok => requireScope(ok, 'scriptChanged', 'script');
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
    // The type is unknown before dispatch. On a page that used the alias,
    // verify every external script address before sending its request.
    request(url) {
      const doc = current;
      check(doc);
      const key = hash('sha256', url.href);
      const duplicate = Object.hasOwn(doc.files, key);
      if (doc.reviewed) check(Object.hasOwn(doc.reviewed, key));
      if (doc.reviewed || doc.pinned) check(!doc.sealed && !duplicate);
      doc.duplicate ||= duplicate;
      doc.files[key] = null;
      doc.pending++;
      return response => {
        const type = response.headers['content-type'].toLowerCase();
        const legacy = legacyScript.test(type);
        if (legacy || response.scriptDigest) {
          check(doc === current && !doc.sealed && !doc.duplicate && (!expected || doc.reviewed));
          doc.pinned = true;
        }
        let value = hash('sha256', type + '\n' + hash('sha256', response.body));
/* scriptFile */        if (response.scriptDigest) {
/* scriptFile */          value = 'inline:' + hash('sha256', value + '\n' + response.scriptDigest);
/* scriptFile */          delete response.scriptDigest;
/* dependency */          if (response.importDigest) {
/* dependency */            value = 'inline:import:' + hash('sha256', value + '\n' + response.importDigest);
/* dependency */            counts.directImports = (counts.directImports ?? 0) + 1;
/* dependency */          }
/* dependency */          delete response.importDigest;
/* scriptFile */        }
        if (doc.reviewed) check(doc.reviewed[key] === value);
/* scriptFile */        if (value.startsWith('inline:')) counts.inlineScripts = (counts.inlineScripts ?? 0) + 1;
        if (legacy) counts.legacyScripts = (counts.legacyScripts ?? 0) + 1;
        doc.files[key] = value;
        doc.pending--;
      };
    },
    confirm() {
      const doc = current;
      check(doc);
      if (doc.sealed) return;
      if (doc.reviewed) check(doc.pinned && Object.keys(doc.files).length === Object.keys(doc.reviewed).length);
      if (doc.pinned) {
        check(!doc.pending && !doc.duplicate);
        pins[doc.index] = Object.fromEntries(Object.entries(doc.files).sort());
      }
      doc.sealed = true;
    },
  };
}
