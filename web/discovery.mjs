import { hash, randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { screen } from '../skills/a11yquest-interview/scripts/share.mjs';
import { restrictRequests } from '../skills/a11yquest-playwright/scripts/network.mjs';
import { protectGuest, publicAddress } from '../skills/a11yquest-playwright/scripts/public-guest.mjs';
import { write } from './artifacts.mjs';
import { Problem } from './author.mjs';
import { observe } from './observations.mjs';

const expired = 'This visit is no longer available. Check the address again.';
const timeoutMs = 30000;
const validMs = 5 * 60_000;

async function visit(id, url, counts, signal) {
  const { chromium } = await import('../references/ilts-04/node_modules/@playwright/test/index.mjs');
  signal.throwIfAborted();
  const { PATH, HOME, USERPROFILE, TMPDIR, TEMP, SystemRoot } = process.env;
  const browser = await chromium.launch({ timeout: timeoutMs,
    env: { PATH, HOME, USERPROFILE, TMPDIR, TEMP, SystemRoot } });
  try {
    signal.throwIfAborted();
    const page = await browser.newPage({ acceptDownloads: false, serviceWorkers: 'block',
      javaScriptEnabled: false, offline: true, storageState: { cookies: [], origins: [] } });
    const guard = await protectGuest(page, url, counts, restrictRequests, signal);
    guard.arm(url);
    const response = await page.goto(url, { timeout: timeoutMs });
    guard.confirm();
    if (!response?.ok() || counts.requests !== 1) throw new Error();
    const observation = await observe(page, { visit: id, signal });
    guard.confirm();
    return observation;
  } finally {
    await browser.close();
  }
}

// Each workspace owns at most one pending or running visit. No browser,
// account, path, request headers or execution steps come from the client.
export function discovery(root, prepared, onObservation) {
  const known = new Set(prepared.map(site => new URL(site.url).origin));
  let pending, active;

  function record(id, phase, data) {
    write(join(root, 'visit-' + id + '-' + phase + '.json'), JSON.stringify({ id, at: Date.now(), ...data }));
  }

  return async function handle(action, data, disconnect) {
    if (action === 'visitpreview') {
      if (active) throw new Problem('Stop the current visit before checking another address.');
      onObservation();
      pending = undefined;
      let address;
      try {
        if (Object.keys(data).length !== 1) throw new Error();
        address = publicAddress(data.url);
        screen(address.href);
      } catch {
        throw new Problem('Use a public https:// address with a simple path. Leave out sign-in links, private data, queries and fragments.', 'url');
      }
      if (known.has(address.origin)) throw new Problem('Use the prepared journey for this site.', 'url');
      const url = address.href;
      const token = randomUUID();
      pending = { token, url, until: Date.now() + validMs };
      return { token, url, details: [
        'Open this address once as a signed-out guest. The site can record your network address and the page you request.',
        'Only the page address is sent. Your steps, saved accounts and cookies stay here. No AI service is contacted.',
        'Read one HTML page with scripts and other files blocked. No links, form actions, test runs or retries are allowed.',
        'Save a private record of the address, headings, control names and states, link destinations and focus on this computer.',
        'The choice expires in 5 minutes. The visit stops after 30 seconds. Stopping cannot undo a request already sent.',
      ] };
    }
    if (action === 'visitstop') {
      if (data.token && pending?.token === data.token) {
        pending = undefined;
        return { outcome: 'declined' };
      }
      if (!active || active.token !== data.token) throw new Problem(expired);
      active.controller.abort();
      return { outcome: 'stopping' };
    }
    if (action !== 'visitallow' || active || !pending || pending.token !== data.token) throw new Problem(expired);
    const { url, token, until } = pending;
    pending = undefined;
    if (Date.now() >= until || data.url !== url || Object.keys(data).length !== 2) throw new Problem(expired);

    const id = randomUUID();
    const controller = new AbortController();
    const deadline = AbortSignal.timeout(timeoutMs);
    const signal = AbortSignal.any([controller.signal, deadline, ...(disconnect ? [disconnect] : [])]);
    const counts = { requests: 0, blockedRequests: 0 };
    const start = performance.now();
    active = { token, controller };
    // A missing result after this exclusive receipt means interrupted or
    // unknown. The allowance is already consumed even if startup fails.
    try {
      record(id, 'started', { urlSha256: hash('sha256', url), environment: 'Public',
        policy: 2, action: 'guest-document', maxRequests: 1, timeoutMs });
      let outcome, observation;
      try {
        observation = await visit(id, url, counts, signal);
        signal.throwIfAborted();
        write(join(root, 'visit-' + id + '-observation.json'), JSON.stringify(observation));
        // Only counts and fixed vocabulary belong in the receipt and editor.
        const { headings, controls, scope } = observation.browserState.value;
        counts.observation = observation.status === 'observed'
          ? { scope: scope.role, headings: headings.length, controls: controls.length }
          : { unavailable: true };
        outcome = 'completed';
      } catch {
        outcome = deadline.aborted ? 'expired' : signal.aborted ? 'cancelled' : 'unverified';
      }
      const result = { outcome, ...counts, elapsedMs: Math.round(performance.now() - start),
        uncertain: outcome !== 'completed' && counts.requests > 0 };
      record(id, 'finished', result);
      if (outcome === 'completed') onObservation(observation);
      return result;
    } finally {
      active = undefined;
    }
  };
}
