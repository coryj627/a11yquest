import { hash } from 'node:crypto';
import { observeScriptRequests } from './script-initiator.mjs';

// Installed only in a private Chromium world on the starting document. This
// binding cannot perform browser actions and is never exposed to page scripts.
function observeRefusal() {
  window.addEventListener('securitypolicyviolation', event => {
    if (['img-src', 'font-src', 'media-src', 'style-src-attr'].includes(event.effectiveDirective)) return;
    const valid = window === window.top && event.isTrusted && event.disposition === 'enforce' &&
      event.effectiveDirective === 'script-src' && event.blockedURI === 'eval';
    globalThis.reportRefusal(valid
      ? JSON.stringify([event.sourceFile, event.lineNumber, event.columnNumber]) : 'null');
  }, true);
}

// Chromium can deliver both audits before either event. Track three ordered
// streams. A console signal cannot create an entry or replace a trusted event.
export async function blockedEvaluation(page, session, reject, expected, observer) {
  const replay = !session;
  const sources = new Map();
  const audits = [];
  let policyDigest, events = 0, signals = 0, sealed = false;
  let waiting;
/* author */  let delayed;
  function missing() {
    if (events < audits.length) return signals < audits.length ? 'both' : 'event';
    if (signals < audits.length) return 'signal';
  }
  function matched() {
    if (waiting && !missing()) waiting.resolve(true);
  }
  // Freeze the verified audits at the original cutoff. Only their outstanding
  // events and signals may catch up. The journey deadline can end this sooner.
  async function synchronize(stopped) {
/* author */    const gap = missing();
    stopped?.throwIfAborted();
    const limit = 100;
    const pending = Promise.withResolvers();
    const expire = () => pending.resolve(false);
    waiting = { until: performance.now() + limit, resolve: pending.resolve };
    const timer = setTimeout(expire, limit);
    stopped?.addEventListener('abort', expire, { once: true });
    try {
      const complete = await pending.promise;
      stopped?.throwIfAborted();
/* author */      if (complete) delayed = gap;
      return complete;
    } finally {
      waiting = undefined;
      clearTimeout(timer);
      stopped?.removeEventListener('abort', expire);
    }
  }
  function location(url, line, column) {
    const bytes = sources.get(url);
    if (!policyDigest || !bytes || !Number.isSafeInteger(line) || line < 1 || !Number.isSafeInteger(column) || column < 1) return;
    return hash('sha256', JSON.stringify([url, line, column, bytes, policyDigest]));
  }
  const worldName = 'a11yQuest-refusal';
  try {
    if (replay) {
      if (!expected) return reject('unavailable');
      session = await page.context().newCDPSession(page);
      await session.send('Audits.enable');
      observer = await observeScriptRequests(session);
      page.once('close', () => observer?.clear());
    }
    session.on('Audits.issueAdded', ({ issue }) => {
      const detail = issue.details.contentSecurityPolicyIssueDetails;
      if (!detail || ['img-src', 'font-src', 'media-src', 'style-src-attr'].includes(detail.violatedDirective)) return;
      if (sealed && !waiting && detail.contentSecurityPolicyViolationType !== 'kEvalViolation') return;
      if (sealed) return reject('late');
      if (detail.isReportOnly !== false || detail.contentSecurityPolicyViolationType !== 'kEvalViolation' ||
          detail.violatedDirective !== 'script-src') return reject('conflict');
      const index = audits.length;
      if (index >= 2) return reject('limit');
      const point = detail.sourceCodeLocation;
      // Chromium audit coordinates are zero-based. Trusted DOM events are one-based.
      const digest = point && location(point.url, point.lineNumber + 1, point.columnNumber + 1);
      if (digest && audits.some(a => a.digest === digest)) return reject('repeated');
      if (!digest || !observer?.verifiedPosition(index, point)) return reject('source');
      if (expected && expected[index] !== digest) return reject('changed');
      audits.push({ point, digest });
    });
    await session.send('Runtime.enable');
    await session.send('Page.enable');
    await session.send('Runtime.addBinding', { name: 'reportRefusal', executionContextName: worldName });
    session.on('Runtime.bindingCalled', ({ name, payload }) => {
      if (name !== 'reportRefusal') return;
      if (sealed && !waiting) return reject('late');
      if (waiting && performance.now() >= waiting.until) return reject('incomplete');
      if (!audits[events]) return reject('unmatched');
      let point;
      try { point = JSON.parse(payload); } catch { return reject('unmatched'); }
      if (!Array.isArray(point) || point.length !== 3 || location(...point) !== audits[events].digest) return reject('unmatched');
      events++;
      matched();
    });
    const { identifier } = await session.send('Page.addScriptToEvaluateOnNewDocument', {
      worldName, source: '(' + observeRefusal.toString() + ')()',
    });
    return {
      get waiting() { return Boolean(waiting); },
/* author */      get missing() { return missing(); },
/* author */      get delayed() { return delayed; },
      policy(value) {
        if (sealed) return;
        if (policyDigest || typeof value !== 'string' || !value) return reject('conflict');
        policyDigest = hash('sha256', value);
      },
      source(url, body) {
        if (sealed) return;
        if (audits.length && sources.has(url)) return reject('source');
        sources.set(url, sources.has(url) ? null : hash('sha256', body));
        if (replay) observer?.delivering(url, body);
      },
      reported(message, key) {
        if (sealed && !waiting) return reject('late');
        if (waiting && performance.now() >= waiting.until) return reject('incomplete');
        if (!audits[signals] || message !== 'a11yQuest:blocked-evaluation ' + key + ' ' + (signals + 1)) {
          return reject('unmatched');
        }
        signals++;
        matched();
      },
      async seal(stopped) {
        await session.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
        if (sealed) return reject('late');
        sealed = true;
        try {
          // A missing replay audit cannot be supplied by a later attempt.
          if (expected && expected.length !== audits.length) return reject('incomplete');
          const verified = () => audits.every(({ point }, i) => observer.verifiedPosition(i, point));
          if (!verified()) return reject('source');
          if (missing()) {
            if (!await synchronize(stopped) || missing()) return reject('incomplete');
            if (!verified()) return reject('source');
          }
          if (audits.length) return audits.map(a => a.digest);
        } finally {
          sources.clear();
          audits.length = 0;
          if (replay) observer?.clear();
        }
      },
    };
  } catch {
    reject('unavailable');
  }
}
