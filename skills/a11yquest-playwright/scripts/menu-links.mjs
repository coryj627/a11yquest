import { hash } from 'node:crypto';
import { publicAddress } from './public-guest.mjs';

// Match the author's wording like the menu check, but keep the path exact.
export function menuTarget(section, label, url) {
  return hash('sha256', JSON.stringify([section.toLowerCase(), label.toLowerCase(), url]));
}

// A finite public vocabulary, shared by operator setup and the offline runner.
// The digest covers the whole row so fields cannot be mixed across entries.
export function menuLinks(rows, origin) {
  if (!Array.isArray(rows) || !rows.length || rows.length > 32) return;
  const title = text => typeof text === 'string' && text.length <= 80 &&
    /^\p{L}[\p{L}\p{M}]*(?:[ -]\p{L}[\p{L}\p{M}]*)*$/u.test(text);
  const seen = new Set();
  const links = [];
  for (const row of rows) {
    if (!row || typeof row !== 'object' || Object.keys(row).length !== 3 ||
        !['section', 'label', 'href'].every(key => Object.hasOwn(row, key))) return;
    const { section, label, href } = row;
    if (!title(section) || !title(label) || seen.has(label.toLowerCase()) ||
        typeof href !== 'string' || !/^\/[a-z]+(?:[/-][a-z]+)*\/?$/.test(href)) return;
    seen.add(label.toLowerCase());
    const url = publicAddress(origin + href).href;
    links.push({ section: section.toLowerCase(), label: label.toLowerCase(),
      digest: hash('sha256', JSON.stringify([section, label, href])),
      target: menuTarget(section, label, url), url });
  }
  return links;
}

// Missing cache information grants nothing. Reject signs of personalization
// or a conflicting cache policy even for an independently reviewed endpoint.
export function publicMenuHeaders(headers) {
  return !['set-cookie', 'vary', 'www-authenticate', 'authentication-info'].some(key => Object.hasOwn(headers, key)) &&
    (!Object.hasOwn(headers, 'cache-control') || /^public(?:,\s*max-age=\d+)?$/i.test(headers['cache-control']));
}

export function menuDestination(pin, origin, body, value) {
  const links = menuLinks(value, origin);
  // Reject ambiguous encodings (including overwritten or duplicate keys).
  if (!links || !Buffer.from(JSON.stringify(value)).equals(body) ||
      !links.every(row => pin.publicLinks.includes(row.digest))) return;
  return links.find(row => row.target === pin.target)?.url;
}
