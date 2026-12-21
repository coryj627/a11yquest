import assert from 'node:assert/strict';
import test from 'node:test';
import { chromium, expect } from '../ilts-04/node_modules/@playwright/test/index.mjs';
import { start, transport } from '../playwright/document-transport.mjs';
import { protectInteractive } from '../../skills/a11yquest-playwright/scripts/interactive.mjs';

// Capture the current guard's policy on a blank synthetic document. The
// comparison below uses separate offline pages so it can observe events
// that arrive after a real guest would already have stopped.
async function fixture(t) {
  const net = transport(t.mock);
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const options = { offline: true, acceptDownloads: false, serviceWorkers: 'block' };
  const initial = await browser.newPage(options);
  const guard = await protectInteractive(initial, start, { blockedRequests: 0 });
  const response = await initial.goto(await guard.begin());
  guard.confirm();
  const host = await response.headerValue('content-security-policy');
  assert.ok(host && !host.includes('unsafe-eval'));
  assert.deepEqual(net.requests, ['/']);
  await initial.context().close();

  return async ({ code, expected, extra, reportOnly, count, pauses = false }) => {
    const page = await browser.newPage(options);
    try {
      const session = await page.context().newCDPSession(page);
      const positions = new Set();
      const events = [];
      let enforced = 0, advisory = 0, exceptions = 0, uncaught = 0, requests = 0;
      session.on('Audits.issueAdded', ({ issue }) => {
        const detail = issue.details.contentSecurityPolicyIssueDetails;
        if (detail?.contentSecurityPolicyViolationType !== 'kEvalViolation') return;
        if (detail.isReportOnly) {
          advisory++;
          return;
        }
        enforced++;
        const point = detail.sourceCodeLocation;
        if (point?.url === start) positions.add(JSON.stringify([point.scriptId, point.lineNumber, point.columnNumber]));
      });
      session.on('Runtime.bindingCalled', ({ name, payload }) => {
        if (name === 'screenReport') events.push(payload);
      });
      session.on('Runtime.exceptionThrown', () => uncaught++);
      await session.send('Runtime.enable');
      await session.send('Audits.enable');
      await session.send('Page.enable');
      if (pauses) {
        // Experimental only. A page can throw an EvalError itself, and a
        // blocked string timer need not throw any exception.
        session.on('Debugger.paused', ({ reason, data }) => {
          if (reason === 'exception' && data?.className === 'EvalError') exceptions++;
          return session.send('Debugger.resume');
        });
        await session.send('Debugger.enable', { maxScriptsCacheSize: 0 });
        await session.send('Debugger.setPauseOnExceptions', { state: 'all' });
      }
      const worldName = 'policy-comparison';
      await session.send('Runtime.addBinding', { name: 'screenReport', executionContextName: worldName });
      function listen(policy) {
        window.addEventListener('securitypolicyviolation', event => {
          if (!event.isTrusted || event.blockedURI !== 'eval' || event.effectiveDirective !== 'script-src') return;
          globalThis.screenReport(event.disposition === 'report' ? 'advisory'
            : event.originalPolicy === policy ? 'hostText' : 'otherText');
        }, true);
      }
      await session.send('Page.addScriptToEvaluateOnNewDocument', {
        worldName, source: '(' + listen.toString() + ')(' + JSON.stringify(host) + ')',
      });
      const headers = { 'content-type': 'text/html', 'content-security-policy': extra ? host + ', ' + extra : host };
      if (reportOnly) headers['content-security-policy-report-only'] = reportOnly;
      await page.addInitScript(input => { window.fixture = input; }, { count, host });
      await page.route('**/*', route => {
        if (++requests !== 1 || route.request().url() !== start) return route.abort();
        return route.fulfill({ headers, body: '<body><script>' + code + '</script>' });
      });
      await page.goto(start);
      await expect.poll(() => events.length).toBe(expected);
      assert.equal(await page.evaluate(() => window.ran), undefined);
      assert.equal(requests, 1);
      return { enforced, advisory, positions: positions.size, events, exceptions, uncaught };
    } finally {
      await page.context().close();
    }
  };
}

const attempt = 'try{eval("window.ran=true")}catch{}';
const twice = 'for(let i=0;i<2;i++){' + attempt + '}';
const policy = "script-src 'unsafe-inline' https:";

test('evaluation reports distinguish policies only when their trusted evidence differs', async t => {
  const observe = await fixture(t);
  const single = await observe({ code: attempt, expected: 1 });
  assert.deepEqual(single, { enforced: 1, advisory: 0, positions: 1, events: ['hostText'], exceptions: 0, uncaught: 0 });
  const repeated = await observe({ code: twice, expected: 2 });
  assert.deepEqual(repeated, { ...single, enforced: 2, events: ['hostText', 'hostText'] });
  const distinct = await observe({ code: attempt.repeat(2), expected: 2 });
  assert.deepEqual(distinct, { ...repeated, positions: 2 });
  const overlap = await observe({ code: attempt, extra: policy, expected: 2 });
  assert.deepEqual(overlap, { ...repeated, events: ['hostText', 'otherText'] });
  const identical = await observe({ code: attempt, extra: policy + ', ' + policy, expected: 3 });
  assert.deepEqual(identical, { ...single, enforced: 3, events: ['hostText', 'otherText', 'otherText'] });
  const advisory = await observe({ code: attempt, reportOnly: policy, expected: 2 });
  assert.deepEqual(advisory, { ...single, advisory: 1, events: ['hostText', 'advisory'] });
});

test('evaluation reports can coincide for different attempt counts with the same document and headers', async t => {
  const observe = await fixture(t);
  // Only the fixture input differs. One attempt gets a second copy of the
  // enforced policy. The second case repeats the call under the host alone.
  const setup = 'if(fixture.count===1){const tag=document.createElement("meta");' +
    'tag.httpEquiv="Content-Security-Policy";tag.content=fixture.host;document.head.append(tag);tag.remove()}' +
    'for(let i=0;i<fixture.count;i++)';
  for (const pauses of [false, true]) {
    for (const operation of [attempt, 'setTimeout("window.ran=true",0)']) {
      const code = setup + '{' + operation + '}';
      for (const count of [1, 2]) {
        const evidence = await observe({ code, count, pauses, expected: 2 });
        assert.deepEqual(evidence, { enforced: 2, advisory: 0, positions: 1, events: ['hostText', 'hostText'],
          exceptions: pauses && operation === attempt ? count : 0, uncaught: 0 });
      }
    }
  }
  const unrelated = await observe({ code: attempt + 'try{throw new EvalError()}catch{}', pauses: true, expected: 1 });
  assert.equal(unrelated.exceptions, 2);
  assert.equal(unrelated.enforced, 1);
});
