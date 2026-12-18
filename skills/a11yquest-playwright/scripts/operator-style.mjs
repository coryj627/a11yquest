import { publicAddress } from './public-guest.mjs';

// Shared by operator setup, exploration and standalone replay. A syntactic
// match alone never grants permission to send a request.
export function operatorStyle(input) {
  if (typeof input !== 'string' || input.length > 2048) return;
  const url = URL.parse(input);
  if (!url || url.href !== input ||
      !/^\/(?:(?:assets|static)\/)?(?:styles|stylesheet|theme)$/.test(url.pathname) ||
      !/^\?(?:theme=(?:light|dark)|media=(?:screen|print))$/.test(url.search)) return;
  try {
    if (publicAddress(url.origin + url.pathname).href + url.search === input) return url;
  } catch {}
}
