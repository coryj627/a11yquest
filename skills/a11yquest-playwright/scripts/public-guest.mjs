// Also embedded in standalone public guest tests. Only Node built-ins here.
import dns from 'node:dns/promises';
import * as fs from 'node:fs';
import https from 'node:https';
import { BlockList, isIP, SocketAddress } from 'node:net';
import { networkInterfaces } from 'node:os';

const unavailable = () => new Error('The public destination could not be verified.');

// The trusted operator writes a new private scope file on approval. The
// runner also binds its digest and consumes its ID with exclusive creation.
export function freshGuestPermission(path) {
  const fd = fs.openSync(path, 'r');
  try {
    const file = fs.fstatSync(fd);
    const age = Date.now() - Math.floor(file.mtimeMs);
    if (!file.isFile() || file.size > 65536 || age < 0 || age >= 300000 ||
        (process.platform !== 'win32' && (file.mode & 0o077))) throw unavailable();
    return fs.readFileSync(fd);
  } finally {
    fs.closeSync(fd);
  }
}

// Require an unambiguous DNS name and a simple path. URL parsing alone also
// accepts credentials, alternate numeric addresses and normalized paths.
export function publicAddress(input) {
  if (typeof input !== 'string' || input.length > 2048 ||
      !/^https:\/\/[a-z0-9.-]+(?:\/[A-Za-z0-9._~/-]*)?$/.test(input)) throw unavailable();
  const url = URL.parse(input);
  if (!url || (url.href !== input && url.origin !== input) || isIP(url.hostname) ||
      url.hostname.length > 253 || !/\.[a-z]{2,63}$/.test(url.hostname) ||
      /\.(localhost|local|localdomain|internal|home|lan|arpa|onion|invalid|test|example)$/.test(url.hostname) ||
      url.hostname.split('.').some(label => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label) ||
        label.startsWith('xn--')) ||
      url.pathname.includes('//') || /[a-z0-9_-]{32,}/i.test(url.pathname) ||
      /\b(auth|login|logout|password|session|secret|token|invite|reset|verify|unsubscribe|callback|signature)\b/i.test(url.pathname)) {
    throw unavailable();
  }
  return url;
}

// Conservative subsets of public unicast. Exclude entire special-purpose
// allocations even when an individual exception is globally reachable.
const reserved = new BlockList();
for (const cidr of [
  '0.0.0.0/8', '10.0.0.0/8', '100.64.0.0/10', '127.0.0.0/8', '169.254.0.0/16', '172.16.0.0/12',
  '192.0.0.0/24', '192.0.2.0/24', '192.31.196.0/24', '192.52.193.0/24', '192.88.99.0/24',
  '192.168.0.0/16', '192.175.48.0/24', '198.18.0.0/15', '198.51.100.0/24', '203.0.113.0/24',
  '224.0.0.0/3', '2001::/23', '2001:db8::/32', '2002::/16', '2620:4f:8000::/48', '3fff::/20',
]) {
  const [address, bits] = cidr.split('/');
  reserved.addSubnet(address, Number(bits), 'ipv' + isIP(address));
}
const unicast = new BlockList();
unicast.addSubnet('2000::', 3, 'ipv6');

async function destination(hostname) {
  // Use an absolute name, independent of the host's DNS search suffixes.
  const answers = await dns.lookup(hostname + '.', { all: true });
  if (!answers.length) throw unavailable();
  const local = new BlockList();
  for (const entry of Object.values(networkInterfaces()).flat()) {
    local.addAddress(entry.address, entry.family.toLowerCase());
  }
  const addresses = answers.map(({ address, family }) => {
    const type = 'ipv' + family;
    if (![4, 6].includes(family) || isIP(address) !== family || address.includes('%') ||
        (family === 6 && !unicast.check(address, type)) ||
        reserved.check(address, type) || local.check(address, type)) throw unavailable();
    return new SocketAddress({ address, family: type }).address;
  });
  return [...new Set(addresses)].sort();
}

// One connection, no ambient proxy, cookies, authorization, redirect or retry.
// Pin the socket to a checked literal while retaining the DNS name for TLS.
async function documentBytes(url, address, signal, counts, readResponse, resourceProgress) {
  const response = await new Promise((resolve, reject) => {
    const req = https.request({
      hostname: address, port: 443, servername: url.hostname, rejectUnauthorized: true,
      agent: false, method: 'GET', path: url.pathname + url.search, signal,
      headers: { Host: url.hostname, Accept: url.search && url.pathname.endsWith('.json') ? 'application/json' : url.search ? 'text/css' : 'text/html', 'Accept-Encoding': 'identity' },
    }, resolve);
    req.on('error', reject);
    req.once('socket', socket => socket.once('secureConnect', () => {
      if (!socket.authorized || socket.remoteAddress !== address || signal.aborted) {
        req.destroy(unavailable());
        return;
      }
/* author */      if (resourceProgress) {
/* author */        // A local write can finish without a reply. It cannot prove server receipt.
/* author */        resourceProgress.stage = 'dispatch';
/* author */        const sent = () => {
/* author */          if (resourceProgress.stage === 'dispatch') resourceProgress.stage = 'waiting';
/* author */        };
/* author */        req.once('finish', sent);
/* author */        req.once('error', () => req.off('finish', sent));
/* author */      }
      counts.requests++;
      req.end();
    }));
  });
  try {
    if (readResponse) return await readResponse(response);
    const headers = response.headers;
    if (response.statusCode !== 200 || headers.location || headers.refresh ||
        headers['content-disposition'] || headers['content-encoding'] ||
        !/^text\/html(?:\s*;\s*charset=["']?utf-8["']?)?$/i.test(headers['content-type'] ?? '')) throw unavailable();
    const chunks = [];
    let size = 0;
    for await (const chunk of response) {
      size += chunk.length;
      if (size > 2 * 1024 * 1024) throw unavailable();
      chunks.push(chunk);
    }
    if (!response.complete) throw unavailable();
    return Buffer.concat(chunks);
  } finally {
    response.destroy();
  }
}

export async function protectGuest(page, start, counts, restrictRequests, signal) {
  const origin = publicAddress(start).origin;
  const context = page.context();
  const controller = new AbortController();
  const stopped = controller.signal;
  let pending, expected, pins;
  counts.requests = 0;
  function stop() {
    if (stopped.aborted) return;
    controller.abort();
    context.close().catch(() => {});
  }
  signal?.throwIfAborted();
  signal?.addEventListener('abort', stop, { once: true });
  page.once('close', stop);
  for (const event of ['download', 'dialog', 'frameattached']) page.once(event, stop);
  context.on('page', other => { if (other !== page) stop(); });
  page.on('framenavigated', frame => {
    if (frame !== page.mainFrame() || frame.url() !== expected) stop();
  });
  // The browser has no direct network path. The shared policy with no
  // permitted origin denies requests not handled by the document route.
  await context.setOffline(true);
  await restrictRequests(page, null, counts);
  await context.route('**/*', async route => {
    const request = route.request();
    if (!request.isNavigationRequest()) return route.fallback();
    try {
      stopped.throwIfAborted();
      if (!pending || request.frame() !== page.mainFrame() ||
          request.method() !== 'GET' || request.url() !== pending.href) throw unavailable();
      const target = pending;
      pending = undefined;
      // No resolution during preview. Reject mixed answers and any change
      // between the initial check and each connection in this visit.
      pins ??= await destination(target.hostname);
      stopped.throwIfAborted();
      const current = await destination(target.hostname);
      stopped.throwIfAborted();
      if (pins.join(',') !== current.join(',')) throw unavailable();
      const body = await documentBytes(target, pins[0], stopped, counts);
      stopped.throwIfAborted();
      await route.fulfill({ status: 200, body, headers: {
        'content-type': 'text/html; charset=utf-8',
        'content-security-policy': "sandbox; default-src 'none'; base-uri 'none'; form-action 'none'; style-src 'unsafe-inline'",
        'x-dns-prefetch-control': 'off',
      } });
    } catch {
      counts.blockedRequests++;
      stop();
    }
  });
  return {
    arm(address) {
      stopped.throwIfAborted();
      const target = publicAddress(address);
      if (pending || target.origin !== origin || (!expected && target.href !== start)) throw unavailable();
      pending = target;
      expected = target.href;
    },
    confirm() {
      stopped.throwIfAborted();
      if (pending || !expected || page.url() !== expected) throw unavailable();
    },
    stop,
  };
}
export { destination, documentBytes };
