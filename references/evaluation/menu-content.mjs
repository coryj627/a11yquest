import { hash } from 'node:crypto';
import { byRole } from '../../web/observations.mjs';

// Read-only evaluation after openGuest and resolution. No action, permission,
// saved evidence or fallback when Playwright no longer holds the response.
export async function menuContent({ page, guard }, opener, menu) {
  guard.confirm();
  const requests = await page.requests();
  const docs = requests.filter(r => r.isNavigationRequest() && r.frame() === page.mainFrame());
  if (docs.length !== 1 || docs[0].url() !== page.url()) throw new Error('Opening document unavailable');
  const response = await docs[0].response();
  if (!response?.ok()) throw new Error('Opening document unavailable');
  const html = await response.text();
  const source = html.replace(/\s+/g, ' ').toLowerCase();
  const contains = text => source.includes(text.replace(/\s+/g, ' ').toLowerCase());
  const literal = { opener: contains(opener.control.name), section: contains(menu.section), link: contains(menu.link) };

  // Only count denials confirmed by this guard. A quoted path can also be
  // unrelated data. It says nothing about the unseen response or permission.
  const missing = new Set(guard.background.digests);
  const fetches = [];
  for (const request of requests) {
    const kind = request.resourceType();
    if (kind !== 'fetch' && kind !== 'xhr') continue;
    if (!missing.delete(hash('sha256', request.url()))) continue;
    if (kind === 'fetch') fetches.push(new URL(request.url()).pathname);
  }
  if (missing.size) throw new Error('Incomplete setup history');
  const quoted = fetches.filter(path => html.includes(JSON.stringify(path)));

  // Parse copied text only in a detached document. Never mount it, load its
  // resources, run its scripts again or give the guest access to the copy.
  const isolated = await page.context().browser().newContext({
    offline: true, javaScriptEnabled: false, serviceWorkers: 'block', acceptDownloads: false,
  });
  const labels = { ...menu, opener: opener.control.name };
  let opening;
  try {
    await isolated.route('**/*', route => route.abort());
    opening = await (await isolated.newPage()).evaluate(structure, { html, labels });
  } finally {
    await isolated.close();
  }
  const rendered = await page.evaluate(structure, { labels });
  const roles = await matches(page, opener, menu);
  guard.confirm();
  return { literal, opening, rendered, roles, fetches: { withheld: fetches.length, quotedPaths: quoted.length } };
}

// Literal labels and DOM structure are separate from computed role names.
// Count a label once even when a link wraps a span with the same text.
function structure({ html, labels }) {
  const root = html === undefined ? document : new DOMParser().parseFromString(html, 'text/html');
  const nav = 'nav,[role="navigation"]';
  const normalize = s => s.trim().replace(/\s+/g, ' ').toLowerCase();
  const all = [...root.querySelectorAll('body *:not(script,style,noscript,template)')].filter(el => !el.closest('noscript'));
  function summary(elements) {
    const count = selector => elements.filter(el => el.matches(selector)).length;
    const names = new Set();
    for (const el of elements) {
      if (el.hasAttribute('aria-label')) names.add(normalize(el.getAttribute('aria-label')));
      if (!el.childElementCount || el.matches('a,button,h1,h2,h3,h4,h5,h6,[role]')) names.add(normalize(el.textContent));
    }
    return {
      opener: names.has(normalize(labels.opener)), section: names.has(normalize(labels.section)),
      link: names.has(normalize(labels.link)), navigations: count(nav), lists: count('ul,ol,[role="list"]'),
      links: count('a[href],[role="link"]'), buttons: count('button,[role="button"]'),
      disclosures: count('[aria-expanded],[aria-controls],[aria-haspopup]'),
    };
  }
  return { document: summary(all), navigation: summary(all.filter(el => el.closest(nav))) };
}

async function matches(page, opener, menu) {
  const index = opener.scopePath.findIndex(s => s.role === 'navigation');
  if (index < 0) throw new Error('Unique navigation required');
  const nav = opener.scopePath.slice(0, index + 1).reduce(byRole, page);
  if (await nav.count() !== 1) throw new Error('Unique navigation required');
  const target = byRole(opener.scopePath.reduce(byRole, page), opener.control);
  const relationship = await target.evaluate(el => ({
    openerDisclosure: el.matches('[aria-expanded],[aria-controls],[aria-haspopup]'),
    itemButtons: el.closest('li,[role="listitem"]')?.querySelectorAll('button,[role="button"]').length ?? 0,
  }), undefined, { timeout: 3000 });
  const name = text => new RegExp('^' + RegExp.escape(text) + '$', 'iu');
  const section = name(menu.section);
  const link = name(menu.link);
  const panels = includeHidden => nav.getByRole('region', { name: section, includeHidden })
    .or(nav.getByRole('group', { name: section, includeHidden }));
  const named = (role, name) => includeHidden => nav.getByRole(role, { name, includeHidden });
  async function counts(locate) {
    const exposed = await locate(false).evaluateAll(nodes => ({
      exposed: nodes.length,
      visible: nodes.filter(el => el.checkVisibility({ visibilityProperty: true, opacityProperty: true })).length,
    }));
    return { ...exposed, includingHidden: await locate(true).count() };
  }
  return {
    ...relationship,
    panels: await counts(panels), headings: await counts(named('heading', section)),
    links: await counts(named('link', link)), buttons: await counts(named('button', link)),
    sectionButtons: await counts(named('button', section)), items: await counts(named('menuitem', link)),
    nested: await panels(false).getByRole('link', { name: link }).count(),
  };
}
