import { hash, randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { screen } from '../skills/a11yquest-interview/scripts/share.mjs';
import { restrictRequests } from '../skills/a11yquest-playwright/scripts/network.mjs';
import { protectGuest, publicAddress } from '../skills/a11yquest-playwright/scripts/public-guest.mjs';
import { protectInteractive, wwwStart, unsafeGuestAction } from '../skills/a11yquest-playwright/scripts/interactive.mjs';
import { menuLinks } from '../skills/a11yquest-playwright/scripts/menu-links.mjs';
import { menuDataAddress } from '../skills/a11yquest-playwright/scripts/menu-data.mjs';
import { operatorStyle } from '../skills/a11yquest-playwright/scripts/operator-style.mjs';
import { write } from './artifacts.mjs';
import { Problem } from './author.mjs';
import { observe } from './observations.mjs';
import { exploration } from './exploration.mjs';
import { watchArticle } from '../skills/a11yquest-playwright/scripts/restricted-article.mjs';
import { startingAddress } from './guided.js';

const expired = 'This visit is no longer available. Check the address again.';
const timeoutMs = 30000;
const validMs = 5 * 60_000;

// Take a private snapshot at startup. No host pattern, arbitrary parameter
// or operator rule is ever supplied by the author or learned from the page.
export function stylesheetInventory(rules = []) {
  const entries = new Map();
  const invalid = () => new Error('Check the operator stylesheet rules.');
  if (!Array.isArray(rules) || rules.length > 16) throw invalid();
  for (const rule of rules) {
    if (!rule || Object.keys(rule).length !== 2 || !operatorStyle(rule.url) ||
        typeof rule.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(rule.sha256) ||
        entries.has(rule.url)) throw invalid();
    entries.set(rule.url, rule.sha256);
  }
  return entries;
}

// Only the operator can attest to the exact public read and its contents.
// Snapshot both at startup. A guest page cannot grant itself a new read.
export function reviewedMenu(rule) {
  if (rule === undefined) return;
  const invalid = () => new Error('Check the operator menu data rule.');
  const url = menuDataAddress(rule?.url);
  if (!url || typeof rule.page !== 'string' || Object.keys(rule).length !== 3 ||
      !Object.hasOwn(rule, 'page') || !Object.hasOwn(rule, 'url')) throw invalid();
  const page = publicAddress(rule.page);
  if (page.href !== rule.page || page.origin !== url.origin || unsafeGuestAction(page.pathname)) throw invalid();
  const pin = { page: hash('sha256', page.href), address: hash('sha256', url.href) };
  if (Object.hasOwn(rule, 'sha256')) {
    const { sha256 } = rule;
    if (typeof sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(sha256)) throw invalid();
    return { page: page.href, select: () => ({ ...pin, sha256 }) };
  }
  if (!Object.hasOwn(rule, 'publicLinks')) throw invalid();
  const links = menuLinks(rule.publicLinks, page.origin);
  if (!links || rule.publicLinks.some(row => Object.values(row).some(unsafeGuestAction))) throw invalid();
  screen(rule.publicLinks);
  const publicLinks = links.map(row => row.digest).sort();
  return {
    page: page.href,
    select({ section, link }) {
      const chosen = links.find(row => row.section === section.toLowerCase() && row.label === link.toLowerCase());
      if (chosen) return { ...pin, publicLinks, target: chosen.target };
    },
  };
}

export async function openGuest(url, counts, signal, interactive = false, landing, styles, xhrPolicy, menuData, nativeFrom, evaluationPolicy, article = false) {
  const { chromium } = await import('../references/ilts-04/node_modules/@playwright/test/index.mjs');
  signal.throwIfAborted();
  const { PATH, HOME, USERPROFILE, TMPDIR, TEMP, SystemRoot } = process.env;
  const browser = await chromium.launch({ timeout: timeoutMs,
    env: { PATH, HOME, USERPROFILE, TMPDIR, TEMP, SystemRoot } });
  try {
    signal.throwIfAborted();
    const page = await browser.newPage({ acceptDownloads: false, serviceWorkers: 'block',
      javaScriptEnabled: interactive, offline: true, storageState: { cookies: [], origins: [] } });
    if (interactive && article) throw new Error();
    let guard = interactive ? await protectInteractive(page, url, counts, signal, landing)
      : await protectGuest(page, url, counts, restrictRequests, signal);
    if (nativeFrom !== undefined) guard.forDialog(nativeFrom);
    if (evaluationPolicy === 3) await guard.forHeader();
    if (interactive && styles) guard.styles.configure(styles);
    // Both outcome checks reuse the original one-denial guard.
    if (interactive && [1, 2, 3].includes(xhrPolicy)) guard.background.forOutcome();
    if (interactive && xhrPolicy === 3) guard.background.blockMenuBag();
    if (menuData) {
      if (!interactive || xhrPolicy !== 3) throw new Error();
      await guard.background.configureMenu(menuData);
    }
    if (article) guard = await watchArticle(page, guard, counts);
    if (!interactive) guard.arm(url);
    const response = await page.goto(interactive ? await guard.begin() : url, { timeout: timeoutMs });
    if (interactive) await guard.background.ready();
    if (evaluationPolicy === 3) await guard.sealEvaluation();
    guard.confirm();
    if (!response?.ok() || (!interactive && counts.requests !== 1)) throw new Error();
    return { page, guard, close: () => browser.close() };
  } catch (error) {
    await browser.close();
    throw error;
  }
}

async function visit(id, url, counts, signal) {
  const { page, guard, close } = await openGuest(url, counts, signal);
  try {
    const observation = await observe(page, { visit: id, signal });
    guard.confirm();
    return observation;
  } finally {
    await close();
  }
}

// Each workspace owns at most one pending or running visit. No browser,
// account, path, request headers or execution steps come from the client.
export function discovery(root, prepared, onObservation, onComplete, interactive, stylesheetRules, { cardTrial, filterProvider, menuRule } = {}) {
  const known = new Set(prepared.map(site => new URL(site.url).origin));
  const explorer = exploration(root, { address, open: openGuest, environment: 'Public', interactive, stylesheetRules, menuRule, onObservation, onComplete, cardTrial, filterProvider });
  let pending, active;

  function address(input) {
    let target;
    try {
      target = publicAddress(startingAddress(input));
      screen(target.href);
      if (interactive && unsafeGuestAction(target.pathname)) throw new Error();
    } catch {
      throw new Problem('Enter a public domain or a full https:// address with a simple path. Leave out sign-in links, private data, queries and fragments.', 'url');
    }
    if (known.has(target.origin) || (interactive && wwwStart(target.href) && known.has(new URL(wwwStart(target.href)).origin))) throw new Problem('Use the prepared journey for this site.', 'url');
    return target.href;
  }

  function record(id, phase, data) {
    write(join(root, 'visit-' + id + '-' + phase + '.json'), JSON.stringify({ id, at: Date.now(), ...data }));
  }

  async function handle(action, data, disconnect, revision, interpretation) {
    if (action.startsWith('explore')) {
      if (active) throw new Problem('Stop the current visit before exploring.');
      if (action === 'explorepreview') pending = undefined;
      return explorer.handle(action, data, disconnect, revision, interpretation);
    }
    if (explorer.active()) throw new Problem('Stop exploring before checking another address.');
    if (action === 'visitpreview') {
      if (active) throw new Problem('Stop the current visit before checking another address.');
      onObservation();
      pending = undefined;
      if (Object.keys(data).length !== 1) throw new Problem(expired);
      const url = address(data.url);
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
  }
  return Object.assign(handle, { address, close: explorer.close });
}
