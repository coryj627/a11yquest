import { hash } from 'node:crypto';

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

// A header link is only a candidate for verification. A page message cannot
// replace either the browser audit or the matching trusted violation event.
export async function blockedEvaluation(page, session, reject, expected) {
  let audit, event, signal, sealed = false;
  const sources = new Map();
  function location(url, line, column) {
    const bytes = sources.get(url);
    if (!bytes || !Number.isSafeInteger(line) || line < 1 || !Number.isSafeInteger(column) || column < 1) return;
    return hash('sha256', JSON.stringify([url, line, column, bytes]));
  }
  const worldName = 'a11yQuest-refusal';
  try {
    if (!session) {
      // Authoring already attempted to attach. Only a standalone replay starts here.
      if (!expected) return reject('unavailable');
      session = await page.context().newCDPSession(page);
      await session.send('Audits.enable');
    }
    session.on('Audits.issueAdded', ({ issue }) => {
      const detail = issue.details.contentSecurityPolicyIssueDetails;
      if (!detail || ['img-src', 'font-src', 'media-src', 'style-src-attr'].includes(detail.violatedDirective)) return;
      if (sealed && detail.contentSecurityPolicyViolationType !== 'kEvalViolation') return;
      const source = detail.sourceCodeLocation;
      if (sealed) return reject('late');
      if (detail.isReportOnly !== false || detail.contentSecurityPolicyViolationType !== 'kEvalViolation' ||
          detail.violatedDirective !== 'script-src') return reject('conflict');
      if (audit) return reject('repeated');
      if (!source) return reject('source');
      // Chromium reports zero-based locations here and one-based DOM positions.
      audit = location(source.url, source.lineNumber + 1, source.columnNumber + 1);
      if (!audit) return reject('source');
      if (expected && expected !== audit) reject('changed');
    });
    await session.send('Runtime.enable');
    await session.send('Page.enable');
    await session.send('Runtime.addBinding', { name: 'reportRefusal', executionContextName: worldName });
    session.on('Runtime.bindingCalled', ({ name, payload }) => {
      if (name !== 'reportRefusal') return;
      if (sealed || event || !audit) return reject('unmatched');
      let point;
      try { point = JSON.parse(payload); } catch { return reject('unmatched'); }
      if (!Array.isArray(point) || point.length !== 3) return reject('unmatched');
      event = location(...point);
      if (event !== audit) reject('unmatched');
    });
    const { identifier } = await session.send('Page.addScriptToEvaluateOnNewDocument', {
      worldName, source: '(' + observeRefusal.toString() + ')()',
    });
    return {
      source(url, body) {
        if (sealed) return;
        if (audit && sources.has(url)) return reject('source');
        sources.set(url, sources.has(url) ? null : hash('sha256', body));
      },
      reported() {
        if (sealed || signal || !audit) return reject('unmatched');
        signal = true;
      },
      async seal() {
        // A protocol round trip drains earlier evidence before the first action.
        // No observer is installed on the destination or on a script-free step.
        await session.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
        sealed = true;
        sources.clear();
        if (!audit && !event && !signal && !expected) return;
        if (!audit || audit !== event || !signal || (expected && expected !== audit)) return reject('incomplete');
        return audit;
      },
    };
  } catch {
    // No permission to rely on an unobserved refusal.
    reject('unavailable');
  }
}
