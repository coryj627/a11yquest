// Evaluation only. The trusted host supplies responses or a read-only channel.
// There is deliberately no client for a live origin or pass-through branch.
import { hash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { publicAddress } from '../../skills/a11yquest-playwright/scripts/public-guest.mjs';
import { unsafeGuestAction } from '../../skills/a11yquest-playwright/scripts/interactive.mjs';
import { launcher } from './isolated-launch.mjs';

const types = new Map([
  ['document', 'text/html'], ['stylesheet', 'text/css'], ['script', 'text/javascript'],
  ['fetch', 'application/json'], ['xhr', 'application/json'],
]);
const MiB = 1024 ** 2;
export const fingerprint = value => hash('sha256', JSON.stringify(value));

export function application(start, responses) {
  const origin = publicAddress(start).origin;
  const files = new Map();
  let bytes = 0;
  if (!Array.isArray(responses) || responses.length > 64) throw Error('Inventory limit');
  for (const entry of responses) {
    const { url, type, body, policy = '' } = entry;
    const address = publicAddress(url);
    if (!types.has(type) || files.has(url) || address.href !== url || unsafeGuestAction(address.pathname) ||
        (address.origin !== origin && !['script', 'stylesheet'].includes(type)) ||
        Object.keys(entry).some(key => !['url', 'type', 'body', 'policy'].includes(key)) ||
        typeof policy !== 'string' || !/^[ -~]{0,4096}$/.test(policy) ||
        typeof body !== 'string' || !body || !body.isWellFormed()) throw Error('Invalid response');
    const length = Buffer.byteLength(body);
    bytes += length;
    if (length > 2 * MiB || bytes > 12 * MiB) throw Error('Response limit');
    const headers = { 'content-type': types.get(type) + '; charset=utf-8' };
    if (policy) headers['content-security-policy'] = policy;
    files.set(url, { type, headers, body, id: fingerprint([url, type, headers, body]) });
  }
  if (files.get(start)?.type !== 'document') throw Error('Missing start');
  return { files, digest: fingerprint([...files.values()].map(file => file.id).sort()) };
}

// The only allowed document transitions are the initial load and one
// matching, same-window anchor navigation per explicitly armed link.
export function boundary(context, page, files, expected, delivery, refusals) {
  let next, current, committing, refused, anchor;
  const received = [];
  let attempts = 0;
  const pending = new Set();
  const used = new Set();
  const remaining = expected?.slice();
  const stop = reason => { refused ??= Error(reason); };
  const check = () => { if (refused) throw refused; };

  context.on('page', other => { if (other !== page) stop('Unexpected window'); });
  for (const event of ['dialog', 'download', 'worker', 'frameattached', 'crash', 'pageerror']) {
    page.on(event, () => stop('Unexpected ' + event));
  }
  context.on('requestfailed', request => {
    if (!refusals?.failed(request)) stop('Failed request');
  });
  context.on('requestfinished', request => pending.delete(request));
  page.on('framenavigated', frame => {
    if (frame !== page.mainFrame() || !committing || frame.url() !== committing) stop('Unexpected navigation');
    current = committing;
    committing = undefined;
  });

  async function intercept(route) {
    const request = route.request();
    const url = request.url();
    try {
      check();
      if (++attempts > 96 || request.method() !== 'GET' || request.postDataBuffer() !== null ||
          request.frame() !== page.mainFrame()) throw Error('Request refused');
      // Only a declared, non-navigation refusal can terminate here. It
      // consumes a request slot and never reaches the delivery callback.
      if (refusals?.has(url)) {
        if (committing || !current || request.isNavigationRequest() || current !== request.frame().url() ||
            request.redirectedFrom() || request.headers().cookie || request.headers()['proxy-authorization']) {
          throw Error('Request refused');
        }
        await refusals.deny(route);
        check();
        return;
      }
      const file = files.get(url) ?? delivery?.asset(url);
      const document = file?.type === 'document';
      // Bind each response to the document that requested it. Order within
      // that document can vary, but moving a read to another page cannot.
      const owner = document ? url : request.frame().url();
      if (!document && (!current || owner !== current || committing)) throw Error('Unconfirmed document');
      const id = file && fingerprint([owner, file.id]);
      const index = remaining?.indexOf(id);
      if (!file || index === -1 || request.resourceType() !== file.type ||
          request.isNavigationRequest() !== document || (document && next !== url)) {
        throw Error('Request refused');
      }
      if (document) {
        if (current && anchor !== url) throw Error('Missing anchor navigation');
        anchor = undefined;
        next = undefined;
        committing = url;
      }
      if (refusals && (file.origin || file.selector)) {
        await refusals.beforeRead(url, file.type, owner);
        check();
      }
      if (remaining) remaining.splice(index, 1);
      received.push(id);
      used.add(url);
      pending.add(request);
      if (delivery) await delivery.send(route, file, owner);
      else await route.fulfill({ status: 200, headers: file.headers, body: file.body });
    } catch {
      stop('Request refused');
      await route.abort().catch(() => {});
    }
  }

  function confirm() {
    check();
    if (next || committing || page.url() !== current || page.frames().length !== 1) throw Error('Unverified navigation');
  }
  function arm(url) {
    check();
    if (next || committing || files.get(url)?.type !== 'document' || url === current) throw Error('Unapproved document');
    next = url;
  }
  async function install() {
    const session = await context.newCDPSession(page);
    await session.send('Page.enable');
    session.on('Page.frameRequestedNavigation', event => {
      if (anchor || event.reason !== 'anchorClick' || event.disposition !== 'currentTab' || event.url !== next) {
        stop('Unexpected navigation');
      } else anchor = event.url;
    });
    await context.routeWebSocket('**/*', socket => {
      stop('Socket refused');
      return socket.close().catch(() => {});
    });
    await refusals?.install(session, stop);
    await context.route('**/*', intercept);
    return session;
  }
  function settled() {
    confirm();
    refusals?.confirm();
    check();
    if (pending.size) throw Error('Incomplete delivery');
  }
  function receipt() {
    settled();
    if (remaining?.length || used.size !== files.size) throw Error('Incomplete delivery');
    return received.slice().sort();
  }
  async function finish() {
    const record = receipt();
    await context.close();
    check();
    if (received.length !== record.length) throw Error('Late request');
    return record;
  }
  return { install, confirm, settled, arm, check, finish };
}

export async function guest(chromium, start, responses, expected, operate, narrow = false) {
  const { files, digest } = application(start, responses);
  if (expected && digest !== expected.digest) throw Error('Application changed');
  return isolated(chromium, narrow, async (context, page) => {
    const guard = boundary(context, page, files, expected?.received);
    await guard.install();
    guard.arm(start);
    try {
      await page.goto(start, { waitUntil: 'load' });
      guard.confirm();
      const steps = await operate({ page, guard });
      const received = await guard.finish();
      const result = { start, digest, received, steps };
      if (expected && !isDeepStrictEqual(expected, result)) throw Error('Replay changed');
      return result;
    } catch (error) {
      guard.check();
      throw error;
    }
  });
}

// Each evaluation installs its own policy before the first navigation.
export async function isolated(chromium, narrow, visit) {
  const cleanup = [];
  let browser;
  try {
    browser = await chromium.launch(launcher({ after: fn => cleanup.push(fn) }));
    const context = await browser.newContext({
      acceptDownloads: false, serviceWorkers: 'block', javaScriptEnabled: true,
      storageState: { cookies: [], origins: [] }, viewport: { width: narrow ? 320 : 1280, height: 800 },
    });
    context.setDefaultTimeout(3000);
    return await visit(context, await context.newPage());
  } finally {
    try { await browser?.close(); } finally { for (const remove of cleanup) remove(); }
  }
}

// A module can finish rendering after load. Waiting does not select a
// candidate for dispatch. Both paths still check uniqueness and scope.
export async function ready({ page, guard }, control) {
  guard.confirm();
  try {
    await page.getByRole(control.role, { name: control.name, exact: true }).waitFor({ state: 'visible' });
  } catch {
    guard.check();
    throw Error('Unresolved action');
  }
  guard.confirm();
}

export function checkStep(step) {
  const link = step.check === 'destination' && step.control.role === 'link' && step.url;
  const modal = step.check === 'dialog' && step.control.role === 'button' && !step.url;
  if ((!link && !modal) || step.input !== 'click' || step.nativeFrom !== undefined ||
      unsafeGuestAction(step.control.name) || step.scopePath.some(part => unsafeGuestAction(part.name))) {
    throw Error('Outside application journey');
  }
}
