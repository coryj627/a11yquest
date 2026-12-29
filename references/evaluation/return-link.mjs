// #391. A browser observation is a proposal, never permission to read.
// Inspect the native anchor outside the page's JS world. No activation.
import assert from 'node:assert/strict';
import { unsafeGuestAction } from '../../skills/a11yquest-playwright/scripts/interactive.mjs';
import { fingerprint } from './application-runtime.mjs';

export async function returnLink(page, session, origin, task) {
  const destination = origin + task.path;
  assert.equal(page.url(), destination);
  assert.equal(page.frames().length, 1);
  assert.equal(await page.getByRole('heading', { level: 1 }).count(), 1);
  assert(await page.getByRole('heading', { level: 1, name: task.heading, exact: true }).isVisible());
  const link = page.getByRole('link');
  assert.equal(await link.count(), 1);
  assert.equal(await page.locator('a[href]').count(), 1);
  assert(await link.and(page.locator('a[href="/"]')).isVisible());
  const [node] = await link.ariaSnapshotJSON({ timeout: 1000 });
  assert(node.role === 'link' && typeof node.name === 'string' && node.name.length <= 128 &&
    node.name.trim() && !unsafeGuestAction(node.name));

  function inspect() {
    const links = document.querySelectorAll('a[href]');
    const a = links[0];
    if (links.length !== 1 || !(a instanceof HTMLAnchorElement) || document.querySelector('base') ||
        a.getAttribute('href') !== '/' || a.href !== location.origin + '/' || a.tabIndex < 0 ||
        (a.target && a.target !== '_self') || a.closest('[inert],[hidden],[aria-hidden="true"],[aria-disabled="true"]') ||
        a.matches('[download],[ping],[onclick],[aria-expanded],[aria-haspopup],[referrerpolicy]') ||
        !a.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return null;
    const { x, y, width, height } = a.getBoundingClientRect();
    if (width <= 0 || height <= 0 || !a.contains(document.elementFromPoint(x + width / 2, y + height / 2))) return null;
    const text = a.innerText.trim();
    if (!text || text.length > 128) return null;
    return { source: location.href, url: a.href, text, target: a.target, box: [x, y, width, height] };
  }
  const { frameTree: { frame } } = await session.send('Page.getFrameTree');
  const { executionContextId } = await session.send('Page.createIsolatedWorld', { frameId: frame.id });
  const { result, exceptionDetails } = await session.send('Runtime.callFunctionOn', {
    executionContextId, functionDeclaration: inspect.toString(), returnByValue: true,
  });
  const details = result.value;
  assert(!exceptionDetails && details && details.source === destination && details.url === origin + '/' &&
    !unsafeGuestAction(details.text) && page.url() === destination, 'Unverified return link');
  return fingerprint([task, node.name, details]);
}
