import { consequential } from './consequential.mjs';

// This only describes a rejection by unsafeGuestAction. Never return a
// matched word or use these categories to decide which requests may run.
function actionRule(pathname) {
  const words = pathname.replace(/[-_./]+/g, ' ');
  if (consequential.some(pattern => pattern.test(words))) return 'consequential';
  if (/\b(?:cart|bag|basket)\b/i.test(words)) return 'shoppingBag';
  if (/\b(?:account|sign ?(?:in|up|out)|log ?(?:in|out))\b/i.test(words)) return 'accountAccess';
  return 'guestAction';
}

// Each check runs synchronously, before dispatch. A failed publicAddress
// throws before requireScope can record the stop. Otherwise the guard has
// already stopped the guest at the equality or protected-action check.
export function diagnosePath(counts, requireScope, resource, url, request, check) {
  try {
    check();
  } catch (error) {
    if (!counts.boundary) {
      counts.pathRule = 'publicAddress';
      requireScope(false, 'path', resource);
    } else if (counts.boundary === 'path') {
      counts.resource = resource;
      counts.pathRule = request && url.origin + url.pathname + url.search !== request.url()
        ? 'exactAddress' : actionRule(url.pathname);
    }
    throw error;
  }
}
