// #394. The operator authorizes the three static documents, in order.
// Reconstruct subordinate paths from the current page's public responses.
// Never accept file paths, headers or query parameters from Chromium.
import assert from 'node:assert/strict';
import { fingerprint } from './application-runtime.mjs';
import { localRead, oneVisit } from './on-demand-broker.mjs';
import { receipt } from './on-demand-guest.mjs';
import { bytes, documents, resource } from './multipage-assets.mjs';
import { offline } from './public-host-lab.mjs';
import { reviewedZip, runZip } from './on-demand-lab.mjs';
import { visit } from './multipage-guest.mjs';
import { chromium } from '../ilts-04/node_modules/@playwright/test/index.mjs';
import { virtual as source } from './comparison-browser.mjs';
import { requirements } from '../../web/intent.mjs';

const approved = new WeakMap();

// Parse in a separate disconnected, script-disabled context. Use Chromium's
// CSS parser for font faces rather than treating arbitrary text as URLs.
async function declarations(parser, file, body) {
  if (!['document', 'stylesheet'].includes(file.type)) return [];
  const content = new TextDecoder('utf-8', { fatal: true }).decode(body);
  const entries = await parser.evaluate(({ content, type }) => {
    const entries = [];
    function add(path, kind) {
      if (entries.length >= 64 || !path || path.length > 200) throw Error('Declaration limit');
      entries.push([path, kind]);
    }
    if (type === 'document') {
      const template = document.createElement('template');
      template.innerHTML = content;
      const root = template.content;
      if (root.querySelector('base')) throw Error('Unexpected base');
      for (const el of root.querySelectorAll('script[src],link[rel~="stylesheet" i],img[src]')) {
        if (el.closest('noscript')) continue;
        if (el.localName === 'link') add(el.getAttribute('href'), 'stylesheet');
        else add(el.getAttribute('src'), el.localName === 'img' ? 'image' : 'script');
      }
    } else {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(content);
      for (const rule of sheet.cssRules) {
        if (!(rule instanceof CSSFontFaceRule)) continue;
        const src = rule.style.getPropertyValue('src');
        const match = /^(?:local\([^()]{1,100}\), ){0,4}url\("([^"]+)"\)(?: format\("woff2"\))?$/.exec(src);
        if (!match) throw Error('Unsupported font source');
        add(match[1], 'font');
      }
    }
    return entries;
  }, { content, type: file.type });
  return entries.map(([value, type]) => {
    const parent = type === 'font' && value.startsWith('../') && file.path.lastIndexOf('/') > 0;
    const path = parent ? value.slice(3) : value.replace(/^\//, '');
    assert(/^[a-z0-9_-]+(?:\/[a-z0-9_-]+)*(\.min)?\.[a-z0-9]+$/.test(path));
    const url = new URL(value, source + file.path);
    assert.equal(url.origin, source);
    return resource(url.pathname, type);
  });
}

function broker(parser, port, plan, prior) {
  const docs = documents(plan);
  const pins = new Map(prior?.receipts);
  const cached = new Map(), receipts = new Map(), stages = [];
  const pending = new Set(), allowed = new Map(), required = new Set(), used = new Set();
  const controller = new AbortController();
  const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(30000)]);
  const cancel = () => controller.abort();
  let total = 0, deliveries = 0, failure;
  function reserve(length) {
    total += length;
    assert(total <= 12 * 1024 ** 2);
  }
  function allow(file) {
    allowed.set(file.id, file);
    assert(allowed.size <= 64);
    if (file.type !== 'font') required.add(file.id);
  }
  allow(docs[0]);
  return {
    cancel,
    get failure() { return failure; },
    async read(key) {
      try {
        signal.throwIfAborted();
        const file = allowed.get(key);
        assert(file && !used.has(key) && ++deliveries <= 96, 'Outside page policy');
        if (prior) assert(pins.has(key) && prior.stages[stages.length].includes(key));
        used.add(key);
        pending.add(key);
        let response = cached.get(key);
        if (!response) {
          assert(cached.size + pending.size <= 64);
          response = await localRead(port, { request: file, headers: {}, svgImage: file.type === 'image' }, signal, reserve);
        }
        const body = bytes(file, response);
        if (cached.has(key)) reserve(body.length);
        const pin = receipt(key, response.headers, body);
        if (prior) assert.equal(pin, pins.get(key), 'Response changed');
        for (const entry of await declarations(parser, file, body)) allow(entry);
        signal.throwIfAborted();
        cached.set(key, response);
        receipts.set(key, pin);
        pending.delete(key);
        return structuredClone(response);
      } catch (error) {
        if (!signal.aborted) failure ??= error;
        cancel();
        throw error;
      }
    },
    predict(stage, digest) {
      try {
        signal.throwIfAborted();
        const index = stages.length;
        assert(index < docs.length && !pending.size && required.isSubsetOf(used), 'Incomplete page');
        assert.deepEqual(stage, [...used].sort());
        assert.equal(digest, fingerprint([...receipts].sort()));
        if (prior) assert.deepEqual(stage, prior.stages[index]);
        stages.push(stage);
        allowed.clear();
        required.clear();
        used.clear();
        if (docs[index + 1]) allow(docs[index + 1]);
        return fingerprint([index, stage, digest]);
      } catch (error) { cancel(); throw error; }
    },
    finish() {
      signal.throwIfAborted();
      assert.equal(stages.length, docs.length);
      const record = [...receipts].sort();
      if (prior) assert.deepEqual(record, prior.receipts);
      return { receipts: record, stages };
    },
  };
}

// The author supplies two link names. The operator separately fixes the
// document scope for this static lab and cannot silently replace either.
export function review(brief, pages, navigation, input, original) {
  const route = requirements(brief, source + pages[0].path);
  const plan = structuredClone({ pages, navigation, input });
  documents(plan);
  assert(!route.problem && !route.stop && !route.forbid.length);
  assert.deepEqual(route.actions.map(({ kind, name, navigation }) => [kind, name, navigation]),
    pages.slice(1).map(({ heading }) => ['link', heading, { area: 'page' }]));
  if (original) {
    assert.equal(approved.get(original), fingerprint(original));
    assert.deepEqual(pages.slice(0, 2), original.plan.pages.slice(0, 2));
    assert.equal(navigation, original.plan.navigation);
    assert.equal(input, original.plan.input);
    plan.parent = approved.get(original);
  }
  const spend = oneVisit();
  return async port => {
    spend();
    const scope = { study: 'multipage', firstVisit: 'untrusted-v1' };
    return offline(async parser => {
      const host = broker(parser, port, plan);
      try {
        const evidence = await visit(chromium, plan, scope, host);
        const journey = { scope, plan, ...host.finish(), observation: fingerprint(evidence) };
        approved.set(journey, fingerprint(journey));
        return { journey, evidence };
      } catch (error) { throw host.failure ?? error; }
      finally { host.cancel(); }
    });
  };
}

export function replay(journey, zip, options) {
  const review = approved.get(journey);
  assert(review && review === fingerprint(journey), 'Unknown review');
  reviewedZip(zip, review);
  const spend = oneVisit();
  const prior = structuredClone(journey);
  return async port => {
    spend();
    return offline(async parser => {
      const host = broker(parser, port, prior.plan, prior);
      try {
        const observation = await runZip(zip.cwd, review, host, options);
        assert.equal(observation, prior.observation);
        return host.finish();
      } catch (error) { throw host.failure ?? error; }
      finally { host.cancel(); }
    });
  };
}
