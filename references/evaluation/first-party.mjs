// #390. Local, pre-rendered router fixtures only. Journey intent can
// identify one ordinary link. It cannot name assets or supply HTTP fields.
import assert from 'node:assert/strict';
import { unsafeGuestAction } from '../../skills/a11yquest-playwright/scripts/interactive.mjs';

const literal = /^[a-z]+(?:-[a-z]+)*$/;
export function allowed(path) {
  return !unsafeGuestAction(path) && !/\b(?:api|admin|private|secret|token|session|callback|redirect|oauth)\b/i.test(path);
}

export function firstPartyTask(task) {
  assert.deepEqual(Object.keys(task).sort(), ['header', 'heading', 'label', 'path']);
  const { header, heading, label, path } = task;
  assert(typeof header === 'boolean');
  for (const text of [label, heading]) {
    assert(typeof text === 'string' && /^[A-Za-z][A-Za-z0-9 -]{0,79}$/.test(text) && allowed(text));
  }
  assert(path !== '/' && routeAllowed(path));
  return Object.freeze({ header, heading, label, path });
}

export function routeAllowed(path, source = '/') {
  if (path === '/') return true;
  const prefix = source === '/' ? '/' : source + '/';
  return typeof path === 'string' && path.length <= 160 && path.startsWith(prefix) &&
    literal.test(path.slice(prefix.length)) && allowed(path);
}

// The only supported optimizer variant is a declared local PNG at 1x.
// Capture the basename for the required response disposition.
export const raster = /^\/_next\/image\?url=%2Fassets%2F(?:[a-z]+(?:-[a-z]+)*%2F){0,3}([a-z]+(?:-[a-z]+)*)\.png&w=1080&q=75$/;

export function imageName(path) {
  const match = typeof path === 'string' && path.length <= 256 && raster.exec(path);
  assert(match && allowed(path.replaceAll('%2F', '/')), 'Outside image policy');
  return match[1];
}

export function initialRoutes(markup, task) {
  assert(markup.header.length <= 12, 'Outside navigation policy');
  const header = new Set(markup.header);
  assert(markup.links.includes(task.path) && (!task.header || header.has(task.path)), 'Missing requested link');
  assert([...header].every(path => routeAllowed(path)), 'Outside navigation policy');
  return header.add(task.path);
}

export function pageSegment(source, path) {
  assert(routeAllowed(path, source), 'Outside route policy');
  if (path === '/') return '/__PAGE__';
  return (source === '/' ? path : source + '/$d$slug') + '/__PAGE__';
}
