// #359, #361 and #363. A simulated host and a passive witness, outside both guests.
// Queue host replies only. Native events, hold deadlines and the guard's
// responses are untouched. The witness never supplies approval evidence.
import assert from 'node:assert/strict';
import { hash } from 'node:crypto';

export function scheduleAssets(net, orders, origin, hash, burst) {
  const traffic = net.traffic = [];
  const paths = new Set(orders.flat());
  const outstanding = new Map();
  const foreign = new Map();
  const responses = new Map();
  let batch, group, order;
  process.once('trial-assets', session => {
    net.schedule = (path, send) => {
      if (!paths.has(path)) {
        group = { path, reads: [], replies: [], sent: [], received: [], released: {}, bytes: {}, peak: 0, stylesAfterReady: 0 };
        order = Array.isArray(orders[0]) ? orders[traffic.length] : orders;
        traffic.push(group);
        batch = new Map();
        return send();
      }
      group.reads.push(path);
      batch.set(path, send);
      if (batch.size !== order.length) return;
      // Also stress completion races by releasing all replies together.
      if (burst) for (const path of group.reads.toReversed()) release(path);
      else release(order[0]);
    };
    function release(path) {
      group.replies.push(path);
      batch.get(path)();
    }
    session.on('Network.requestWillBeSent', event => {
      const url = new URL(event.request.url);
      if (url.origin !== origin) {
        // Passive witness for the simulated external files. Record the
        // browser's request and failure, independent of guest counters.
        const entry = { id: event.requestId, url: url.href, type: event.type, failures: 0, responses: 0 };
        (group.external ??= []).push(entry);
        foreign.set(event.requestId, entry);
        return;
      }
      if (!paths.has(url.pathname)) return;
      outstanding.set(event.requestId, { group, path: url.pathname, type: event.type });
      group.peak = Math.max(group.peak, outstanding.size);
    });
    // Count timing only. Never store the browser binding or its contents.
    session.on('Runtime.bindingCalled', ({ name, payload }) => {
      if (payload.startsWith(name + ' ready ')) group.ready = true;
      if (group.ready && payload.startsWith(name + ' load stylesheet ')) group.stylesAfterReady++;
    });
    session.on('trial-delivery', (type, url, digest) => {
      const path = new URL(url).pathname;
      if (type === 'Document') {
        group.document = path;
        return;
      }
      group.sent.push(path);
      group.released[path] = digest;
    });
    session.on('Network.loadingFailed', ({ requestId, errorText, type }) => {
      const entry = foreign.get(requestId);
      if (entry?.type === type && errorText.startsWith('net::ERR_BLOCKED_BY_CLIENT')) entry.failures++;
    });
    session.on('Network.responseReceived', ({ requestId, response, type }) => {
      if (foreign.has(requestId)) foreign.get(requestId).responses++;
      const item = outstanding.get(requestId);
      if (!item) return;
      outstanding.delete(requestId);
      if (item.group !== group || response.status !== 200 || origin + item.path !== response.url ||
          item.type !== type || type !== (item.path.endsWith('.js') ? 'Script' : 'Stylesheet')) return;
      group.received.push(item.path);
      responses.set(requestId, item);
      if (!burst && group.replies.length < order.length) release(order[group.replies.length]);
    });
    session.on('Network.loadingFinished', ({ requestId }) => {
      const item = responses.get(requestId);
      if (!item) return;
      responses.delete(requestId);
      session.send('Network.getResponseBody', { requestId }).then(({ body, base64Encoded }) => {
        const bytes = Buffer.from(body, base64Encoded ? 'base64' : 'utf8');
        item.group.bytes[item.path] = hash('sha256', bytes);
      }).catch(() => { item.group.bytes[item.path] = null; });
    });
  });
}

export function verifyOrder(net, site, pages, stop) {
  assert.deepEqual(net.traffic.map(group => group.path), pages);
  for (const [i, group] of net.traffic.entries()) {
    const order = Array.isArray(site.order[0]) ? site.order[i] : site.order;
    assert.equal(group.document, group.path);
    assert.equal(group.peak, order.length);
    assert.deepEqual(group.reads.toSorted(), order.toSorted());
    assert.deepEqual(group.replies, site.burst ? group.reads.toReversed() : order);
    for (const sequence of [group.sent, group.received]) {
      // In a burst response order can vary. Only the scheduled comparison
      // makes a claim about the precise order Chromium observed.
      if (site.burst) assert.deepEqual(sequence.toSorted(), order.toSorted());
      else assert.deepEqual(sequence, order);
    }
    for (const path of order) {
      const bytes = site.scripts[path]?.body ?? site.styles[path];
      const digest = hash('sha256', bytes);
      assert.equal(group.released[path], digest);
      // A substituted element closes the context immediately at readiness.
      // Require every release digest and native response above, even if
      // shutdown preempts the witness's final asynchronous body read.
      if (stop === 'element' && group === net.traffic.at(-1) && group.bytes[path] == null) continue;
      assert.equal(group.bytes[path], digest);
    }
  }
}
