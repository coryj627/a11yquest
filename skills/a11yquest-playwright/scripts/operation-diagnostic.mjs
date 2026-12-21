// A console message can be forged. Chromium can separately report a policy
// refusal. Keep only the first recognized, enforced kind for this document.
// This observation never triggers, delays or excuses a stop.
function policyKind(issue) {
  const detail = issue.details.contentSecurityPolicyIssueDetails;
  if (!detail || detail.isReportOnly !== false) return;
  if (['img-src', 'font-src', 'media-src', 'style-src-attr'].includes(detail.violatedDirective)) return;
  switch (detail.contentSecurityPolicyViolationType) {
    case 'kEvalViolation': return 'eval';
    case 'kWasmEvalViolation': return 'wasm';
    case 'kInlineViolation': return 'inline';
    case 'kURLViolation':
      switch (detail.violatedDirective) {
        case 'worker-src': return 'worker';
        case 'connect-src': return 'connection';
        case 'script-src':
        case 'script-src-elem': return 'script';
        case 'style-src-elem': return 'stylesheet';
        case 'base-uri': return 'base';
        case 'frame-src': return 'frame';
        case 'form-action': return 'form';
        case 'object-src': return 'object';
        case 'manifest-src': return 'manifest';
      }
  }
}

export async function observePolicy(page, evidence) {
  try {
    const session = await page.context().newCDPSession(page);
    session.on('Audits.issueAdded', ({ issue }) => { evidence.policy ??= policyKind(issue); });
    await session.send('Audits.enable');
    return session;
  } catch {
    // The original guard works even when browser audits are unavailable.
  }
}
