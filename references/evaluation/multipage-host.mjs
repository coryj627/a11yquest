// #394, #396 and #398. Fixed and discovered three-document journeys.
// Reconstruct subordinate paths from the current page's public responses.
// Never accept a network address, header or query from the runner.
import assert from 'node:assert/strict';
import { boundary, fingerprint, isolated } from './application-runtime.mjs';
import { localRead, oneVisit } from './on-demand-broker.mjs';
import { receipt } from './on-demand-guest.mjs';
import { bytes, documents, resource, selectorFile } from './multipage-assets.mjs';
import { articleGuard, coverage, coveragePage, inventory, providerFile } from './article-dependencies.mjs';
import { offline } from './public-host-lab.mjs';
import { reviewedZip, runZip } from './on-demand-lab.mjs';
import { chapterLink, observer, visit } from './multipage-guest.mjs';
import { chromium } from '../ilts-04/node_modules/@playwright/test/index.mjs';
import { virtual as source } from './comparison-browser.mjs';
import { requirements } from '../../web/intent.mjs';
import { publicAddress } from '../../skills/a11yquest-playwright/scripts/public-guest.mjs';

const approved = new WeakMap();

// Parse in a separate disconnected, script-disabled context. Use Chromium's
// CSS parser for font faces rather than treating arbitrary text as URLs.
async function declarations(parser, file, body, plan, response, discovery) {
  // External files are leaves. They can never grant a script, font or
  // stylesheet, even if that path would be legal on the primary site.
  if (file.origin) return [];
  const article = plan.limited || plan.external;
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
  if (article && file.type === 'document') {
    response.dependencies = inventory(entries, source, plan.external, plan.catalog, discovery);
  }
  return entries.flatMap(([value, type]) => {
    if (article && ['script', 'stylesheet'].includes(type)) {
      if ((plan.catalog || plan.fromHTML) && value.includes('?')) return selectorFile(value, type, source);
      if (value.startsWith('https://')) return plan.external ? providerFile(value, source, type) : [];
      return resource(value, type, true);
    }
    const parent = type === 'font' && value.startsWith('../') && file.path.lastIndexOf('/') > 0;
    const path = parent ? value.slice(3) : value.replace(/^\//, '');
    assert(/^[a-z0-9_-]+(?:\/[a-z0-9_-]+)*(\.min)?\.[a-z0-9]+$/.test(path), 'Invalid declaration');
    const url = new URL(value, source + file.path);
    assert.equal(url.origin, source);
    return resource(url.pathname, type);
  });
}

// A new disconnected browser gets only the just-completed document
// and its verified deliveries. It receives no proposed destination.
async function corroborate(document, entries, name, area, external) {
  const files = new Map();
  for (const [file, response, pin] of entries) {
    const body = bytes(file, response);
    assert.equal(receipt(file.id, response.headers, body), pin);
    files.set((file.origin ?? source) + file.path, { ...file, body, dependencies: response.dependencies });
  }
  return isolated(chromium, false, async (context, page) => {
    const blocks = files.get(source + document.path).dependencies && articleGuard(source, files, external);
    const guard = boundary(context, page, files, undefined, undefined, blocks);
    const witness = await observer(await guard.install());
    const url = source + document.path;
    guard.arm(url);
    await page.goto(url, { waitUntil: 'load' });
    guard.confirm();
    const link = await chapterLink(page, witness, name, area);
    await guard.finish();
    return link;
  });
}

function broker(parser, port, plan, prior, providers) {
  // Only the local operator supplies loopback port bindings. No browser
  // message, site data or ZIP can change the map during a visit.
  const ports = new Map(providers);
  if (plan.external) {
    assert(ports.size > 0 && ports.size <= plan.external.length &&
      new Set([port, ...ports.values()]).size === ports.size + 1 &&
      [...ports.values()].every(p => Number.isInteger(p) && p > 0 && p <= 65535), 'Invalid provider bindings');
  } else assert(!ports.size, 'Unexpected provider bindings');
  const docs = documents(plan);
  const pins = new Map(prior?.receipts);
  const destinations = [], pages = [];
  const discovery = plan.fromHTML && { providers: prior?.providerSet ?? plan.retainProviders };
  const cached = new Map(), receipts = new Map(), stages = [];
  const pending = new Set(), allowed = new Map(), required = new Set(), used = new Set();
  const controller = new AbortController();
  const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(30000)]);
  const cancel = () => controller.abort();
  let total = 0, deliveries = 0, failure, checking = false;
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
        assert(!checking && file && !used.has(key) && ++deliveries <= 96, 'Outside page policy');
        if (prior) assert(pins.has(key) && prior.stages[stages.length].includes(key));
        used.add(key);
        pending.add(key);
        let response = cached.get(key);
        if (!response) {
          assert(cached.size + pending.size <= 64);
          const destination = file.origin ? ports.get(file.origin) : port;
          assert(destination, 'Unbound provider');
          response = await localRead(destination, { request: file, headers: {}, svgImage: file.type === 'image' },
            signal, reserve);
        }
        const body = bytes(file, response);
        if (cached.has(key)) reserve(body.length);
        const pin = receipt(key, response.headers, body);
        if (prior) assert.equal(pin, pins.get(key), 'Response changed');
        for (const entry of await declarations(parser, file, body, plan, response, discovery)) allow(entry);
        if (response.dependencies) {
          const page = coveragePage(response.dependencies, pin);
          if (prior) assert.deepEqual(page, prior.coverage.pages[stages.length]);
          pages.push(page);
        }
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
    async predict(stage, proof) {
      try {
        signal.throwIfAborted();
        const index = stages.length;
        assert(!checking && index < docs.length && !pending.size && required.isSubsetOf(used), 'Incomplete page');
        checking = true;
        const keys = [...used].sort();
        assert.deepEqual(stage, keys);
        if (prior) assert.deepEqual(keys, prior.stages[index]);
        const digest = fingerprint(pages.length ? [[...receipts].sort(), pages[index]] : [...receipts].sort());
        if (plan.names?.[index]) {
          const entries = keys.map(key => [allowed.get(key), cached.get(key), receipts.get(key)]);
          const link = await corroborate(docs[index], entries, plan.names[index], plan.areas?.[index], plan.external);
          signal.throwIfAborted();
          assert.equal(proof, fingerprint([digest, link]), 'Independent destination mismatch');
          if (prior) assert.deepEqual(link, prior.destinations[index]);
          if (!index && plan.retain) assert.equal(fingerprint(link), plan.retain, 'First link changed');
          const next = resource(link.path, 'document');
          assert(!cached.has(next.id), 'Revisited document');
          destinations.push(link);
          docs.push(next);
        } else assert.equal(proof, digest);
        stages.push(keys);
        allowed.clear();
        required.clear();
        used.clear();
        if (docs[index + 1]) allow(docs[index + 1]);
        checking = false;
        return fingerprint([index, keys, proof]);
      } catch (error) {
        if (!signal.aborted) failure ??= error;
        cancel();
        throw error;
      }
    },
    finish() {
      signal.throwIfAborted();
      assert(!checking && stages.length === 3 && stages.length === docs.length);
      if (plan.names) assert.equal(destinations.length, 2);
      const record = [...receipts].sort();
      if (prior) assert.deepEqual(record, prior.receipts);
      if (plan.limited || plan.external) assert.equal(pages.length, stages.length);
      return { receipts: record, stages, ...(plan.names && { destinations }),
        ...(plan.fromHTML && { providerSet: discovery.providers }),
        ...(pages.length && { coverage: coverage(plan, pages) }) };
    },
  };
}

function requested(brief, start, discovery = false) {
  const route = requirements(brief, start, false, { mainContent: discovery });
  assert(!route.problem && !route.stop && !route.forbid.length && route.actions.length === 2);
  const areas = route.actions.map(({ kind, navigation }) => {
    assert(kind === 'link' && navigation);
    assert.deepEqual(Object.keys(navigation), ['area']);
    assert(navigation.area === 'page' || (discovery && ['header', 'main'].includes(navigation.area)));
    return navigation.area;
  });
  return { names: route.actions.map(action => action.name), ...(areas.some(area => area !== 'page') && { areas }) };
}

// Discovery takes the start, two link names and optional areas. The
// operator can bind a separate provider policy. Retain it on revision.
export function discover(start, brief, input, original, { limited = false, external, catalog, roles } = {}) {
  assert.equal(typeof limited, 'boolean');
  const path = new URL(start).pathname;
  assert.equal(start, source + path);
  const plan = { start: path, ...requested(brief, start, true), input, ...(limited && { limited }) };
  if (roles !== undefined) {
    assert(!limited && external === undefined && catalog === undefined && Array.isArray(roles) && roles.length <= 4);
    plan.fromHTML = true;
    plan.external = roles.map(([origin, kind]) => {
      assert(origin !== source && publicAddress(origin).origin === origin && ['script', 'stylesheet'].includes(kind));
      return fingerprint([origin, kind]);
    }).sort();
  } else if (catalog !== undefined) {
    assert(!limited && external === undefined && Array.isArray(catalog) && catalog.length <= 5);
    const records = catalog.map(([url, kind]) => selectorFile(url, kind, source));
    plan.catalog = records.map(file => file.id).sort();
    plan.external = records.filter(file => file.origin).map(file => file.id).sort();
  } else if (external !== undefined) {
    assert(Array.isArray(external) && external.length <= 4);
    plan.external = external.map(url => providerFile(url, source).id).sort();
  }
  documents(plan);
  if (original) {
    assert.equal(approved.get(original), fingerprint(original));
    assert.equal(original.plan.start, path);
    assert.equal(original.plan.limited, plan.limited, 'Changed coverage');
    assert.equal(original.plan.fromHTML, plan.fromHTML, 'Changed file policy');
    if (plan.fromHTML) plan.retainProviders = original.providerSet;
    assert.deepEqual(original.plan.external, plan.external, 'Changed provider scope');
    assert.deepEqual(original.plan.catalog, plan.catalog, 'Changed selector scope');
    assert.equal(original.plan.input, input);
    assert.equal(original.plan.names[0], plan.names[0]);
    assert.deepEqual(original.plan.areas, plan.areas, 'Changed area instructions');
    plan.parent = approved.get(original);
    plan.retain = fingerprint(original.destinations[0]);
  }
  return grant(plan);
}

export function review(brief, pages, navigation, input, original) {
  const plan = structuredClone({ pages, navigation, input });
  documents(plan);
  assert.deepEqual(requested(brief, source + pages[0].path).names, pages.slice(1).map(page => page.heading));
  if (original) {
    assert.equal(approved.get(original), fingerprint(original));
    assert.deepEqual(pages.slice(0, 2), original.plan.pages.slice(0, 2));
    assert.equal(navigation, original.plan.navigation);
    assert.equal(input, original.plan.input);
    plan.parent = approved.get(original);
  }
  return grant(plan);
}

function grant(plan) {
  const spend = oneVisit();
  return async (port, providers) => {
    spend();
    const scope = { study: 'multipage', firstVisit: 'untrusted-v1', ...(plan.names && { discover: true }) };
    return offline(async parser => {
      const host = broker(parser, port, plan, undefined, providers);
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
  return async (port, providers) => {
    spend();
    return offline(async parser => {
      const host = broker(parser, port, prior.plan, prior, providers);
      try {
        const observation = await runZip(zip.cwd, review, host, options);
        assert.equal(observation, prior.observation);
        return host.finish();
      } catch (error) { throw host.failure ?? error; }
      finally { host.cancel(); }
    });
  };
}
