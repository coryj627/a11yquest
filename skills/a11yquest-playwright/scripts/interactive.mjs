import { panelGuards } from './sealed-panel.mjs';
import { hash, randomUUID } from 'node:crypto';
import { destination, documentBytes, publicAddress } from './public-guest.mjs';
import { inlineFileProblem } from './inline-disposition.mjs';
import { styleResponses } from './inline-styles.mjs';
import { stylesheetPolicy } from './static-styles.mjs';
import { operatorStyle } from './operator-style.mjs';
import { legacyScript, scriptChecks } from './script-media.mjs';
import { publicMenuHeaders } from './menu-links.mjs';
import { setupFetch } from './setup-fetch.mjs';
import { diagnosePath } from './path-diagnostic.mjs';
import { blockedEvaluation } from './blocked-evaluation.mjs';
import { directImport } from './direct-import.mjs';
import { observeScriptRequests } from './script-initiator.mjs';
import { observePolicy } from './operation-diagnostic.mjs';
import { diagnoseResponse } from './response-diagnostic.mjs';
import { consequential } from './consequential.mjs';

/* dismiss */export const nativeDialogs = new WeakMap();
// Also embedded in the standalone script. The browser stays offline. Only
// the host can make a pinned, credential-free request for a checked target.
export function unsafeGuestAction(text) {
  const words = text.replace(/[-_./]+/g, ' ');
  return consequential.some(pattern => pattern.test(words)) ||
    /\b(?:auth|account|sign ?(?:in|up|out)|log ?(?:in|out)|password|checkout|check out|cart|bag|basket|order|payment|billing|save|confirm|transfer|download|subscribe|apply|upload|invite|reset|unsubscribe|purchase|book now|consent|accept|agree|authorize|opt in|opt out|enroll|join|donation)\b/i.test(words);
}

export function wwwStart(start) {
  const url = publicAddress(start);
  if (url.hostname.startsWith('www.')) return;
  url.hostname = 'www.' + url.hostname;
  return publicAddress(url.href).href;
}

export async function protectInteractive(page, start, counts, signal, landing) {
  const context = page.context();
  const controller = new AbortController();
  const stopped = controller.signal;
  const pins = new Map();
  let pending, expected, first, origin, attempts = 0, bytes = 0;
/* dismiss */  let native;
/* passive */  let sealedDocument;
/* panel */  const panelGuard = { pending: 0 };
/* panel */  panelGuards.set(page, panelGuard);
  counts.requests = 0;
  function stop() {
    if (stopped.aborted) return;
    controller.abort();
    context.close().catch(() => {});
  }
  function outside(category = 'operation', resource, resourceProgress) {
    if (!stopped.aborted) {
      counts.blockedRequests++;
      counts.boundary = category;
/* author */      if (category === 'unverified' && resource === 'stylesheet') {
/* author */        counts.stylesheetStage = resourceProgress?.stage ?? 'unknown';
/* author */      }
/* author */      if (category === 'path') counts.pathRule ??= 'publicAddress';
/* author */      if (category === 'scriptSource' && native?.ready) counts.scriptSourceRule = 'disabled';
      if (resource) counts.resource = resource;
    }
    stop();
  }
  function requireScope(ok, category, resource) {
    if (!ok) {
      outside(category, resource);
      throw new Error('Outside guest scope');
    }
  }
/* fetch */  const background = setupFetch(page, counts, requireScope, unsafeGuestAction);
/* fetch */  page.on('console', msg => { if (msg.text() === 'a11yQuest:unhandled') outside('scriptError', 'script'); });
/* styles */  const styles = stylesheetPolicy(page, stopped, requireScope);
/* author */  styles.onScriptStop = (rule, url) => {
/* author */    if (counts.boundary !== 'scriptSource' || counts.scriptSourceRule) return;
/* author */    counts.scriptSourceRule = rule;
/* author */    if (['missing', 'ineligible', 'preload', 'addressSpelling'].includes(rule)) {
/* author */      counts.scriptInitiator = initiators?.explain(url) ?? 'unknown';
/* author */      if (rule === 'missing') counts.importOperation ??= 'unknown';
/* author */    }
/* author */  };
/* inline */  const css = styleResponses(requireScope, counts, styles);
/* scripts */  const scripts = scriptChecks(requireScope, counts);
/* scripts */  page.on('pageerror', () => outside('scriptError', 'script'));
/* scripts */  page.on('requestfailed', request => { if (request.resourceType() === 'script') outside('scriptError', 'script'); });
  signal?.throwIfAborted();
  signal?.addEventListener('abort', stop, { once: true });
  page.once('close', stop);
/* author */  const evidence = {};
/* author */  function stopOperation(rule) {
/* author */    if (!stopped.aborted) {
/* author */      counts.operationRule = rule;
/* author */      if (rule === 'pageSignal' && evidence.policy) counts.operationPolicy = evidence.policy;
/* author */    }
/* author */    outside();
/* author */  }
/* author */  function checkOperation(rule, ok) {
/* author */    if (!ok && !stopped.aborted) counts.operationRule = rule;
/* author */    requireScope(ok);
/* author */  }
  context.on('page', other => { if (other !== page) stopOperation('newPage'); });
  for (const event of ['download', 'dialog', 'frameattached', 'worker']) page.once(event, () => stopOperation(event));
  page.on('framenavigated', frame => {
/* author */    evidence.policy = undefined;
/* panel */    if (panelGuard.pin) return stopOperation('navigation');
    if (frame !== page.mainFrame() || frame.url() !== expected) stopOperation('navigation');
/* passive */    // Keep the old page sealed while its approved successor is in flight.
/* passive */    else if (!pending && sealedDocument !== expected) sealedDocument = undefined;
  });
  // The CSP sandbox also denies forms, popups, child frames and workers.
  // Observe denied active operations even when Chromium raises no request.
  page.on('console', msg => { if (msg.text() === 'a11yQuest:scope-stop') stopOperation('pageSignal'); });
/* storage */  // The pinned Playwright version blocks registration before a request or worker event.
/* storage */  page.on('console', msg => {
/* storage */    if (msg.type() === 'warning' && msg.text() === 'Service Worker registration blocked by Playwright') stopOperation('serviceWorkerSignal');
/* storage */  });
/* denial */  let evaluation, evaluationDigests, auditSession;
/* pair */  const refusalKey = randomUUID();
/* denial */  page.on('console', msg => {
/* denial */    if (!msg.text().startsWith('a11yQuest:blocked-evaluation')) return;
/* denial */    if (evaluation) evaluation.reported(msg.text(), refusalKey);
/* denial */    else stopOperation('pageSignal');
/* denial */  });
  await context.addInitScript(key => {
/* denial */    const warn = console.warn.bind(console);
    const block = () => warn('a11yQuest:scope-stop');
/* pair */    let ordinal = 0;
/* denial */    const refused = console.warn.bind(console, 'a11yQuest:blocked-evaluation', key);
    addEventListener('securitypolicyviolation', event => {
/* denial */      if (event.isTrusted && event.disposition === 'enforce' && event.effectiveDirective === 'script-src' &&
/* denial */          event.blockedURI === 'eval') return refused(++ordinal);
      if (!['img-src', 'font-src', 'media-src', 'style-src-attr'].includes(event.effectiveDirective)) block();
    });
/* fetch */    // Capture before page scripts can replace logging or cancel the default error report.
/* fetch */    const unhandled = console.warn.bind(console, 'a11yQuest:unhandled');
/* fetch */    addEventListener('unhandledrejection', () => unhandled(), true);
/* scripts */    addEventListener('error', event => { if (event.target instanceof HTMLScriptElement) block(); }, true);
/* passive */    // Register before site listeners. The page can only tighten this document's limits.
/* passive */    const protectedLinks = new WeakSet();
/* passive */    const protect = protectedLinks.add.bind(protectedLinks);
/* passive */    const protectedLink = protectedLinks.has.bind(protectedLinks);
/* passive */    let active = false;
/* passive */    Object.defineProperty(window, '__a11yQuestProtectLink', { value: link => {
/* passive */      protect(link);
/* passive */      active = true;
/* passive */    } });
/* passive */    const stopClick = console.warn.bind(console, 'a11yQuest:scope-stop');
/* passive */    const cancel = Function.call.bind(Event.prototype.preventDefault);
/* passive */    const halt = Function.call.bind(Event.prototype.stopImmediatePropagation);
/* passive */    const path = Function.call.bind(Event.prototype.composedPath);
/* passive */    const some = Function.call.bind(Array.prototype.some);
/* passive */    for (const type of ['click', 'auxclick']) addEventListener(type, event => {
/* passive */      if (!active || (event.isTrusted && !some(path(event), protectedLink))) return;
/* passive */      cancel(event);
/* passive */      halt(event);
/* passive */      stopClick();
/* passive */    }, true);
    addEventListener('submit', event => { event.preventDefault(); block(); }, true);
    HTMLFormElement.prototype.submit = HTMLFormElement.prototype.requestSubmit = block;
    window.open = () => { block(); return null; };
  }, refusalKey);
  await context.setOffline(true);
  await context.routeWebSocket('**/*', socket => { stopOperation('socket'); return socket.close().catch(() => {}); });
/* author */  auditSession = await observePolicy(page, evidence);
/* dependency */  const initiators = await observeScriptRequests(auditSession);
/* dependency */  page.once('close', () => initiators?.clear());
/* dependency */  styles.directImport = (doc, input) => {
/* dependency */    const proof = directImport(doc, input, initiators?.importCaller(doc, input));
/* author */    const explain = doc.explainImport;
/* author */    delete doc.explainImport;
/* author */    if (!stopped.aborted && proof.rule && proof.rule !== 'caller') {
/* author */      counts.importRule = proof.rule;
/* author */      if (proof.rule === 'position' || proof.rule === 'computed') {
/* author */        try {
/* author */          const { operation, insertionRule } = explain();
/* author */          counts.importOperation = operation;
/* author */          if (insertionRule) counts.insertionRule = insertionRule;
/* author */        } catch { counts.importOperation = 'unknown'; }
/* author */      }
/* author */    }
/* dependency */    return proof.digest;
/* dependency */  };

  async function read(url, kind, initial = false, resourceProgress) {
    stopped.throwIfAborted();
/* panel */    requireScope(!panelGuard.pin, 'request', kind);
/* panel */    panelGuard.pending++;
    requireScope(++attempts <= 64, 'limit', kind);
/* author */    diagnosePath(counts, requireScope, kind, url, null, () => {
    requireScope(!unsafeGuestAction(url.pathname), 'path', kind);
/* author */    });
/* inline */    const verifyStyle = kind === 'stylesheet' && css.request(url);
/* author */    if (resourceProgress) resourceProgress.stage = 'lookup';
    if (!pins.has(url.hostname)) pins.set(url.hostname, destination(url.hostname));
    const addresses = await pins.get(url.hostname);
    stopped.throwIfAborted();
    const current = await destination(url.hostname);
    stopped.throwIfAborted();
    requireScope(addresses.join(',') === current.join(','), 'address');
/* settle */    requireScope(!evaluation?.waiting, 'evaluationRequest', kind);
/* author */    if (resourceProgress) resourceProgress.stage = 'connection';
    return documentBytes(url, addresses[0], stopped, counts, async response => {
/* author */      if (resourceProgress) resourceProgress.stage = 'reading';
      const { headers, statusCode } = response;
      const type = headers['content-type'] ?? '';
/* disposition */      const inline = (kind === 'stylesheet' || kind === 'script') && Object.hasOwn(headers, 'content-disposition');
/* author */      let stage = 'headers';
/* author */      try {
/* disposition */      if (inline) {
/* disposition */        const problem = inlineFileProblem(response, url);
/* author */        stage = problem ?? stage;
/* disposition */        requireScope(!problem, 'response', kind);
/* disposition */      } else
      requireScope(!headers.refresh && !headers['content-disposition'] && !headers['content-encoding'], 'response');
      if (initial && [301, 302, 307, 308].includes(statusCode)) {
/* author */        stage = 'redirectTarget';
        const redirect = wwwStart(start);
        requireScope(redirect && (headers.location === redirect || headers.location + '/' === redirect &&
          new URL(redirect).pathname === '/'), 'redirect');
        const target = publicAddress(headers.location);
/* author */        stage = 'redirectLanding';
        requireScope(!landing || landing === target.href, 'redirect');
        return { redirect: target };
      }
      const types = {
/* data */        fetch: /^application\/json(?:\s*;\s*charset=utf-8)?$/i,
        document: /^text\/html(?:\s*;\s*charset=["']?utf-8["']?)?$/i,
        script: /^(?:text|application)\/(?:javascript|ecmascript)(?:\s*;\s*charset=utf-8)?$/i,
        stylesheet: /^text\/css(?:\s*;\s*charset=utf-8)?$/i,
      };
/* data */      if (kind === 'fetch') {
/* author */        stage = 'menuHeaders';
/* inventory */        if (background.menu?.changing) requireScope(publicMenuHeaders(headers), 'response', kind);
/* author */        stage = 'typeFields';
/* data */        const fields = response.headersDistinct?.['content-type'];
/* data */        requireScope(typeof type === 'string' && (!fields || fields.length === 1), 'response', kind);
/* data */      }
/* scripts */      if (kind === 'script') {
/* author */        stage = 'typeFields';
/* scripts */        const fields = response.headersDistinct?.['content-type'];
/* scripts */        requireScope(typeof type === 'string' && (!fields || fields.length === 1), 'response', kind);
/* scripts */        if (!types.script.test(type)) types.script = legacyScript;
/* scripts */      }
/* author */      stage = 'format';
      requireScope(statusCode === 200 && !headers.location && types[kind].test(type), 'response');
/* author */      } catch (error) {
/* author */        if (!counts.responseRule && ['response', 'redirect'].includes(counts.boundary)) {
/* author */          counts.resource = kind;
/* author */          counts.responseRule = diagnoseResponse(stage, response);
/* author */        }
/* author */        throw error;
/* author */      }
      const parts = [];
      let size = 0;
      for await (const chunk of response) {
        stopped.throwIfAborted();
        size += chunk.length;
        bytes += chunk.length;
/* data */        if (kind === 'fetch') requireScope(size <= 65536, 'size', kind);
        requireScope(size <= 2 * 1024 * 1024 && bytes <= 12 * 1024 * 1024, 'size');
        parts.push(chunk);
      }
      checkOperation('incomplete', response.complete);
/* panel */      panelGuard.pending--;
/* author */      if (resourceProgress) resourceProgress.stage = 'verification';
      const safe = { 'content-type': type, 'x-content-type-options': 'nosniff',
        'x-dns-prefetch-control': 'off', 'referrer-policy': 'no-referrer' };
      if (kind === 'document') {
        const policy = "sandbox allow-scripts allow-same-origin; worker-src 'none'; default-src 'none'; base-uri 'none'; form-action 'none'; " +
          "script-src 'unsafe-inline' https:; style-src 'unsafe-inline' https:; connect-src https: http: wss: ws:";
        safe['content-security-policy'] = [policy, headers['content-security-policy']].filter(Boolean).join(', ');
      }
/* scriptFile */      if (kind === 'script' && inline) {
/* dismiss *//* scriptFile */        requireScope(!native?.ready, 'scriptSource', kind);
/* author */        if (resourceProgress) resourceProgress.stage = 'source';
/* scriptFile */        const importDigest = await styles.declaredScript(url.href);
/* scriptFile */        const scriptDigest = hash('sha256', headers['content-disposition']);
/* scriptFile */        return { body: Buffer.concat(parts), headers: safe, scriptDigest, importDigest };
/* scriptFile */      }
/* inline */      if (verifyStyle) {
/* inline */        const body = Buffer.concat(parts);
/* inline */        await verifyStyle(inline, type, body, headers['content-disposition']);
/* inline */        return { body, headers: safe };
/* inline */      }
      return { body: Buffer.concat(parts), headers: safe };
    }, resourceProgress);
  }

  await context.route('**/*', async route => {
    let resource = 'request';
/* author */    // Keep concurrent requests separate. Only outside() can publish the first failure.
/* author */    let resourceProgress;
    try {
      stopped.throwIfAborted();
      const request = route.request();
      const kind = request.resourceType();
/* settle */      requireScope(!evaluation?.waiting, 'evaluationRequest', kind);
/* panel */      requireScope(!panelGuard.pin, 'request', kind);
/* dismiss */      requireScope(!native?.locked, 'request', kind);
      if (['document', 'script', 'stylesheet'].includes(kind)) resource = kind;
/* author */      if (kind === 'stylesheet' || kind === 'script') resourceProgress = { stage: 'unknown' };
      requireScope(request.frame() === page.mainFrame() && request.method() === 'GET' &&
        !request.redirectedFrom(), 'request', resource);
/* passive */      if (sealedDocument) requireScope(request.isNavigationRequest() && pending && request.url() === pending,
/* passive */        'navigation', resource);
      const parsed = URL.parse(request.url());
      requireScope(parsed?.origin === origin, 'origin', resource);
/* author */      if (kind === 'xhr' || kind === 'fetch') resource = kind;
/* data */      const menuRead = background.menu?.supply(route, parsed, expected, read);
/* data */      if (menuRead) return await menuRead;
/* xhr */      if (kind === 'xhr' && parsed.search) {
/* xhr */        requireScope(++attempts <= 64, 'limit', resource);
/* xhr */        return await background.withhold(route, parsed);
/* xhr */      }
/* fetch */      if (kind === 'fetch' && parsed.search) {
/* fetch */        requireScope(++attempts <= 64, 'limit', resource);
/* fetch */        return await background.withhold(route, parsed);
/* fetch */      }
/* styles */      if (parsed.search && kind === 'stylesheet' && !request.isNavigationRequest()) {
/* omit */
        if (/\/[a-z0-9_-]+$/i.test(parsed.pathname) && !operatorStyle(parsed.href)) {
          requireScope(++attempts <= 64, 'limit', resource);
/* author */          diagnosePath(counts, requireScope, resource, parsed, request, () => {
          const base = publicAddress(parsed.origin + parsed.pathname);
          requireScope(base.href + parsed.search === request.url() && !unsafeGuestAction(base.pathname), 'path', resource);
/* author */          });
/* author */          resourceProgress.stage = 'declaration';
          await styles.withhold(request.url());
/* author */          resourceProgress.stage = 'unknown';
          counts.withheldStyles = (counts.withheldStyles ?? 0) + 1;
          return await route.abort('blockedbyclient');
        }
/* end omit */
/* styles */        requireScope(/\.css$/i.test(parsed.pathname) || styles.listed(parsed.href), 'stylePath', resource);
/* author */        resourceProgress.stage = 'declaration';
/* styles */        const url = await styles.authorize(request.url());
/* author */        resourceProgress.stage = 'unknown';
/* styles */        const file = await read(url, kind, false, resourceProgress);
/* styles */        stopped.throwIfAborted();
/* settle *//* styles */        requireScope(!evaluation?.waiting, 'evaluationDelivery', kind);
/* styles */        styles.loaded(url, file.body);
/* author */        resourceProgress.stage = 'delivery';
/* styles */        return await route.fulfill({ status: 200, ...file });
/* styles */      }
      requireScope(!parsed.search, 'query', resource);
      let target;
      try { target = publicAddress(request.url()); }
      catch { return outside('path', resource); }
      let response;
      if (request.isNavigationRequest()) {
        requireScope(kind === 'document' && target.href === pending, 'navigation', resource);
        pending = undefined;
        response = first;
        first = undefined;
      } else {
        requireScope((kind === 'script' && /\.m?js$/i.test(target.pathname)) ||
          (kind === 'stylesheet' && /\.css$/i.test(target.pathname)), 'type', resource);
      }
/* scripts */      const verifyScript = kind === 'script' && scripts.request(target, resourceProgress);
      response ??= await read(target, kind, false, resourceProgress);
      stopped.throwIfAborted();
/* settle */      requireScope(!evaluation?.waiting, 'evaluationDelivery', kind);
/* scripts */      if (kind === 'document') scripts.document();
/* scripts */      if (verifyScript) verifyScript(response);
/* styles */      if (kind === 'document') styles.document(target.href, response.body);
/* inline */      if (kind === 'document') css.document();
/* dismiss */      if (native && kind === 'document' && native.documents++ >= native.from) {
/* dismiss */        response.headers['content-security-policy'] += ", script-src 'none'; connect-src 'none'";
/* dismiss */        native.ready = true;
/* dismiss */      }
/* pair */      if (evaluation && kind === 'document') evaluation.policy(response.headers['content-security-policy']);
/* denial */      if (evaluation && (kind === 'document' || kind === 'script')) evaluation.source(target.href, response.body);
/* dependency */      if (kind === 'document' || kind === 'script') initiators?.delivering(target.href, response.body);
/* author */      if (resourceProgress) resourceProgress.stage = 'delivery';
      await route.fulfill({ status: 200, ...response });
    } catch { outside('unverified', resource, resourceProgress); }
  });
  return {
/* denial */    async forHeader(digest) {
/* denial */      requireScope(!expected && !evaluation, 'evaluation');
/* denial */      evaluation = await blockedEvaluation(page, auditSession, rule => {
/* author */        if (!stopped.aborted && rule === 'repeated') counts.evaluationReports = initiators?.compareReports() ?? 'unknown';
/* author */        if (!stopped.aborted && rule === 'incomplete' && evaluation?.missing) counts.evaluationMissing = evaluation.missing;
/* denial */        if (!stopped.aborted) counts.evaluationRule = rule;
/* denial */        outside('evaluation', 'script');
/* denial */      }, digest, initiators);
/* denial */      stopped.throwIfAborted();
/* denial */    },
/* denial */    async sealEvaluation() {
/* denial */      evaluationDigests = await evaluation?.seal(stopped);
/* author */      if (!stopped.aborted && evaluation?.delayed) counts.evaluationDelay = evaluation.delayed;
/* denial */      stopped.throwIfAborted();
/* denial */      if (evaluationDigests) counts.blockedEvaluation = evaluationDigests.length;
/* denial */    },
/* denial */    get evaluationDigests() { return evaluationDigests; },
/* dismiss */    forDialog(from) {
/* dismiss */      checkOperation('dialogSetup', !expected && !native && Number.isInteger(from) && from >= 0);
/* dismiss */      native = { from, documents: 0 };
/* dismiss */      nativeDialogs.set(page, native);
/* dismiss */    },
    async begin() {
      stopped.throwIfAborted();
      checkOperation('start', !expected && page.url() === 'about:blank');
      const address = publicAddress(start);
      first = await read(address, 'document', true);
      const target = first.redirect ?? address;
      checkOperation('landing', !landing || landing === target.href);
/* panel */      // documentBytes has disposed of this redirect without reading its body.
/* panel */      if (first.redirect) panelGuard.pending--;
      if (first.redirect) first = await read(target, 'document');
      origin = target.origin;
      pending = expected = target.href;
      return target.href;
    },
/* passive */    async protectLink(element) {
/* passive */      sealedDocument = expected;
/* passive */      await element.evaluate(el => window.__a11yQuestProtectLink(el));
/* passive */    },
    arm(address) {
      stopped.throwIfAborted();
      const target = publicAddress(address);
      checkOperation('transition', !pending && page.url() === expected && target.origin === origin && target.href !== expected);
/* inventory */      background.menu?.beforeNavigation(target.href);
      pending = expected = target.href;
    },
    confirm() {
      stopped.throwIfAborted();
      checkOperation('arrival', !pending && expected && page.url() === expected);
/* fetch */      background.confirm();
/* scripts */      scripts.confirm();
/* styles */      styles.confirm();
/* inline */      css.confirm();
/* dependency */      initiators?.clear();
/* author */      evidence.policy = undefined;
    },
/* fetch */    background,
/* scripts */    scripts,
/* styles */    styles,
/* inline */    css,
    stop,
  };
}
