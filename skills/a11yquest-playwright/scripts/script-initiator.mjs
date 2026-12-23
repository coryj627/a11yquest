import { hash } from 'node:crypto';

// Chromium's positions index decoded source, not bytes. Only compare an
// inline script when the reported range identifies that exact original text.
function inlineHash(body, script) {
  if (![script.startLine, script.startColumn, script.endLine, script.endColumn]
    .every(n => Number.isSafeInteger(n) && n >= 0)) return;
  const html = new TextDecoder('utf-8', { fatal: true }).decode(body);
  function offset(line, column) {
    let start = 0;
    while (line--) {
      start = html.indexOf('\n', start) + 1;
      if (!start) return;
    }
    const end = html.indexOf('\n', start);
    if (start + column <= (end < 0 ? html.length : end)) return start + column;
  }
  const start = offset(script.startLine, script.startColumn);
  const end = offset(script.endLine, script.endColumn);
  if (start < end) return hash('sha256', html.slice(start, end));
}

// Observe the browser's own script identities without pausing, fetching or
// reading code back from the page. Only verified positions can support recovery.
export async function observeScriptRequests(session) {
  if (!session) return;
  try {
    await session.send('Network.enable', { maxTotalBufferSize: 0, maxResourceBufferSize: 0 });
    await session.send('Debugger.setSkipAllPauses', { skip: true });
    await session.send('Debugger.enable', { maxScriptsCacheSize: 0 });
  } catch { return; }

  let doc;
  const same = event => doc && event.frameId === doc.frame && event.loaderId === doc.loader;
  session.on('Network.requestWillBeSent', event => {
    const { type, frameId, loaderId, documentURL, requestId, request, initiator } = event;
    if (type !== 'Document' && type !== 'Script') return;
    if (type === 'Document') doc = undefined;
    if (!frameId || !loaderId || !requestId || request?.method !== 'GET' || !request.url ||
        event.redirectResponse || request.urlFragment) {
      doc = undefined;
      return;
    }
    if (type === 'Document' && documentURL === request.url) {
      doc = { frame: frameId, loader: loaderId, url: documentURL, requests: new Map(), deliveries: new Map(),
        ids: new Set(), scripts: new Map() };
    }
    // Playwright doesn't expose the protocol request ID to a route. A join by
    // address is ambiguous on repetition, even when only one response arrived.
    if (!same(event) || documentURL !== doc.url || doc.ids.has(requestId) ||
        doc.requests.has(request.url) || doc.requests.size >= 64) {
      doc = undefined;
      return;
    }
    doc.ids.add(requestId);
    const entry = { requestId, type };
    doc.requests.set(request.url, entry);
    if (type !== 'Script' || !doc.requests.get(doc.url)?.received || !initiator) return;
    if (request.isLinkPreload === true || initiator.type === 'preload') {
      entry.reason = 'preload';
      return;
    }
    const { url, stack } = initiator;
    const top = stack?.callFrames?.[0];
    if (initiator.type === 'parser' && url === doc.url && !stack) entry.reason = 'parser';
    if (initiator.type === 'script') {
      // Static imports can precede scriptParsed. Retain the browser's import
      // hint separately, without claiming to have matched the calling code.
      if (url && !stack && doc.requests.get(url)?.received) entry.reason = 'module';
      if (!url && top) {
        const script = doc.scripts.get(top.scriptId);
        if (script && script.url === top.url) entry.caller = script;
/* dependency */        if (entry.caller) entry.point = { line: top.lineNumber, column: top.columnNumber };
      }
    }
  });
  session.on('Network.responseReceived', event => {
    if (!same(event) || !['Document', 'Script'].includes(event.type)) return;
    const { response } = event;
    const entry = doc.requests.get(response?.url);
    if (!entry || !doc.deliveries.has(response.url) || entry.requestId !== event.requestId || entry.type !== event.type || entry.received ||
        response.status !== 200 || response.fromServiceWorker || response.fromDiskCache || response.fromPrefetchCache) doc = undefined;
    else entry.received = true;
  });
  session.on('Debugger.scriptParsed', script => {
    const { scriptId, url, executionContextAuxData: context, startLine, startColumn, endLine, endColumn } = script;
    if (!doc || !scriptId || !doc.requests.get(url)?.received || context?.isDefault !== true ||
        context.frameId !== doc.frame || script.hasSourceURL || script.isLiveEdit ||
        script.scriptLanguage !== 'JavaScript' || !script.hash) return;
    // A document can contain many inline scripts even with the network cap.
    if (doc.scripts.has(scriptId) || doc.scripts.size >= 256) doc = undefined;
    else doc.scripts.set(scriptId, { url, hash: script.hash, startLine, startColumn, endLine, endColumn });
  });
  // Retain at most two reported points until the existing guard stops or
  // confirms this document. Never wait for later events or group refusals.
  session.on('Audits.issueAdded', ({ issue }) => {
    const detail = issue.details.contentSecurityPolicyIssueDetails;
    if (!doc || detail?.isReportOnly !== false || detail.violatedDirective !== 'script-src' ||
        detail.contentSecurityPolicyViolationType !== 'kEvalViolation') return;
    const reports = doc.reports ??= [];
    if (reports.length >= 2) return;
    const { scriptId, url, lineNumber: line, columnNumber: column } = detail.sourceCodeLocation ?? {};
    const script = doc.scripts.get(scriptId);
    const inRange = script && script.url === url &&
      Number.isSafeInteger(line) && line >= 0 && Number.isSafeInteger(column) && column >= 0 &&
      (line > script.startLine || line === script.startLine && column >= script.startColumn) &&
      (line < script.endLine || line === script.endLine && column < script.endColumn);
    reports.push(inRange ? { script, line, column } : undefined);
  });
  function checkedSource(script) {
    if (!script) return 'unknown';
    const body = doc.deliveries.get(script.url);
    try {
      if (script.url === doc.url) return script.hash === inlineHash(body, script) ? 'documentScript' : 'unknown';
      if (script.hash === hash('sha256', body)) return 'externalScript';
    } catch { /* Undecodable source cannot establish a match. */ }
    return 'unknown';
  }
  return {
    delivering(url, body) {
      // The Playwright route and CDP request notification can arrive in
      // either order. Require both by responseReceived on this same loader.
      if (!doc || doc.deliveries.has(url) || doc.deliveries.size >= 64) doc = undefined;
      else doc.deliveries.set(url, body);
    },
    explain(url) {
      const request = doc?.requests.get(url);
      if (!request || request.type !== 'Script' || doc.deliveries.has(url)) return 'unknown';
      if (request.reason) return request.reason;
      return checkedSource(request.caller);
    },
/* dependency */    importCaller(document, input) {
/* dependency */      const request = doc?.requests.get(input);
/* dependency */      const url = request?.caller?.url;
/* dependency */      if (!url || !request.point || this.explain(input) !== 'externalScript' ||
/* dependency */          doc.url !== document.url || doc.deliveries.get(doc.url) !== document.body ||
/* dependency */          doc.requests.get(url)?.reason !== 'parser' || !doc.requests.get(url).received) return;
/* dependency */      return { url, body: doc.deliveries.get(url), ...request.point };
/* dependency */    },
    verifiedPosition(index, source) {
      const point = doc?.reports?.[index];
      return Boolean(point && point.script === doc.scripts.get(source.scriptId) &&
        point.script.url === source.url && point.line === source.lineNumber && point.column === source.columnNumber &&
        checkedSource(point.script) !== 'unknown');
    },
/* author */    compareReports() {
/* author */      const [first, second] = doc?.reports ?? [];
/* author */      if (!first || !second || checkedSource(first.script) === 'unknown') return 'unknown';
/* author */      if (first.script !== second.script && checkedSource(second.script) === 'unknown') return 'unknown';
/* author */      if (first.script.url !== second.script.url || first.line !== second.line || first.column !== second.column) {
/* author */        return 'different';
/* author */      }
/* author */      return first.script === second.script ? 'same' : 'unknown';
/* author */    },
    clear() { doc = undefined; },
  };
}
