import { hash } from 'node:crypto';

// Also embedded in new interactive replays. Match the existing UTF-8
// parameter rule without adding any other compatibility aliases.
export const legacyScript = /^application\/x-javascript(?:\s*;\s*charset=utf-8)?$/i;

export function scriptChecks(requireScope, counts) {
  const pins = [];
  let current, expected;
  // Several routes may fail as the guest closes. Explain only the first stop.
  function check(ok, rule) {
    if (!ok && !counts.boundary) counts.scriptRule = rule;
    requireScope(ok, 'scriptChanged', 'script');
  }
  return {
    pins,
    expect(reviewed) { expected = reviewed; },
    document() {
      check(!current || current.sealed, 'replaced');
      const index = pins.length;
      check(!expected || index < expected.length, 'extraPage');
      current = { index, reviewed: expected?.[index], files: {}, pending: new Set() };
      pins.push(null);
    },
    // The type is unknown before dispatch. On a page that used the alias,
    // verify every external script address before sending its request.
    request(url, resourceProgress) {
      const doc = current;
      check(doc, 'noDocument');
      const key = hash('sha256', url.href);
      const duplicate = Object.hasOwn(doc.files, key);
      if (doc.reviewed || doc.pinned) {
        check(!doc.sealed, duplicate ? 'lateRepeat' : 'lateRequest');
        check(!duplicate, 'repeated');
      }
      if (doc.reviewed) check(Object.hasOwn(doc.reviewed, key), 'address');
      doc.duplicate ||= duplicate;
      doc.files[key] = null;
      // Track each request independently, even if two addresses coincide.
      const entry = {};
/* author */      entry.progress = resourceProgress;
      doc.pending.add(entry);
      return response => {
        check(doc.pending.has(entry), 'duplicateDelivery');
        const type = response.headers['content-type'].toLowerCase();
        const legacy = legacyScript.test(type);
        if (legacy || response.scriptDigest) {
          check(doc === current, 'replaced');
          check(!doc.sealed, 'lateResponse');
          check(!doc.duplicate, 'repeatedResponse');
          check(!expected || doc.reviewed, 'unexpected');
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
        if (doc.reviewed) check(doc.reviewed[key] === value, 'response');
/* scriptFile */        if (value.startsWith('inline:')) counts.inlineScripts = (counts.inlineScripts ?? 0) + 1;
        if (legacy) counts.legacyScripts = (counts.legacyScripts ?? 0) + 1;
        doc.files[key] = value;
        doc.pending.delete(entry);
      };
    },
    confirm() {
      const doc = current;
      check(doc, 'noDocument');
      if (doc.sealed) return;
      if (doc.pinned || doc.reviewed) {
        check(!doc.duplicate, 'repeatedResponse');
/* author */        if (doc.pending.size && !counts.boundary) {
/* author */          const [entry] = doc.pending;
/* author */          counts.scriptStage = doc.pending.size > 1 ? 'overlap' : entry.progress?.stage ?? 'unknown';
/* author */        }
        check(!doc.pending.size, 'pending');
      }
      if (doc.reviewed) {
        check(Object.keys(doc.files).length === Object.keys(doc.reviewed).length, 'missing');
        check(doc.pinned, 'response');
      }
      if (doc.pinned) {
        pins[doc.index] = Object.fromEntries(Object.entries(doc.files).sort());
      }
      doc.sealed = true;
    },
  };
}
