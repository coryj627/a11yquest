// #261. The extra source of authority exists only in a disposable
// synthetic guest. Neither a page nor an author can supply a release.
import { readFileSync } from 'node:fs';
import { concurrent } from './guest-trial.mjs';
import { chunkRegistration } from './public-navigation.mjs';
import { snapshotStack } from './module-mappings.mjs';
import { predictions } from './predict-mapping.mjs';
import { boundedInventory, inventoryLimit, inventoryWorker } from './bounded-inventory.mjs';

async function isolatedDelivery(release, start, native, counts, requireScope, styles, tools) {
  const { default: dns } = await import('node:dns/promises');
  const { default: https } = await import('node:https');
  const check = ok => requireScope(ok, 'unverified', 'script');
  check(dns.lookup.mock && https.request.mock && start === 'https://field-station.example.org/' && native);
  const digest = value => hash('sha256', value);
  const predictor = tools.predictions(start);
  const report = counts.forecast = { observed: 0, sent: 0 };
  const sources = new Set();
  let sequence = 0, forecast, pair, candidate, proof;
  native.session.on('Network.requestWillBeSent', event => {
    if (event.type !== 'Script') return;
    if (!Object.hasOwn(release.sources, digest(event.request.url))) {
      report.request ??= ++sequence;
      candidate = event.requestId;
    }
  });
  native.session.on('trial-delivery', (type, url) => {
    if (type !== 'Script') return;
    report.sent++;
    if (release.sources[digest(url)]?.input && (report.predicted || report.frozen)) report.lastInput = ++sequence;
    if (forecast?.target === url) report.released = ++sequence;
  });

  // This is a separate, single-use source check for this fixture only.
  // The ordinary declaration check still covers every startup script.
  styles.isolatedSource = (doc, input, missing) => {
    if (!proof || proof.url !== input) return false;
    check(doc.url === start && proof.doc === native.current() && missing && !proof.checked &&
      digest(doc.body) === release.document);
    proof.checked = true;
    return true;
  };
  return {
    request(url) {
      const key = digest(url);
      if (Object.hasOwn(release.sources, key)) {
        check(!proof && !sources.has(key));
        return;
      }
      const doc = native.current();
      const request = doc?.requests.get(url);
      check(!proof && doc?.url === start && request?.stack && request.requestId === candidate &&
        (report.predicted ?? report.frozen) < report.lastInput && report.lastInput < report.request &&
        Object.hasOwn(release.children, key) && sources.size === Object.keys(release.sources).length);
      if (pair) {
        const selected = pair.find(choice => choice.target === url);
        check(selected && tools.requestMapping({ url: start, target: url, ...request.stack }, selected).mapped);
        forecast = selected;
        report.selected = ++sequence;
      }
      check(forecast?.target === url);
      proof = { doc, url, stack: request.stack };
    },
    verify(url, kind, response) {
      const bytes = response.body;
      if (kind === 'document') {
        if (url === start) check(digest(bytes) === release.document);
        else check(proof?.verified && url === new URL('/article', start).href);
        return;
      }
      check(kind === 'script' && response.scriptDigest && !response.importDigest);
      const key = digest(url);
      const source = release.sources[key];
      if (source) {
        check(!proof && !sources.has(key) && digest(bytes) === source.digest);
        sources.add(key);
        if (source.input) {
          check(!report.request && !report.predicted && !report.frozen);
          predictor.observe(bytes);
          if (++report.observed === release.inputs) {
            const result = predictor.snapshot();
            report.choices = result.choices.length;
            if (release.comparePair) {
              // #265. Require two complete, independently pinned alternatives.
              // Never promote a partial inventory or a runtime choice to a prediction.
              const [a, b] = result.choices;
              check(!result.ambiguous && !result.skipped && result.calls === 2 && report.choices === 2 &&
                a.target !== b.target && a.id !== b.id && a.key !== b.key &&
                Object.keys(release.children).length === 2 && result.choices.every(choice =>
                  Object.hasOwn(release.children, digest(choice.target)) &&
                  /^[a-f0-9]{64}$/.test(release.children[digest(choice.target)])));
              pair = result.choices;
              report.frozen = ++sequence;
            } else {
              forecast = result.single;
              if (forecast) report.predicted = ++sequence;
            }
          }
        }
        return;
      }
      check(proof?.checked && proof.url === url && proof.doc === native.current() &&
        !proof.verified && digest(bytes) === release.children[key]);
      report.bytes = ++sequence;
      const match = tools.mappingReport({ url: start, target: url, ...proof.stack, child: bytes }, forecast);
      check(match.linked);
      report.linked = ++sequence;
      proof.verified = true;
    },
    confirm() {
      check(proof?.verified && report.linked < report.released);
    },
  };
}

// Embed the same parser, observation and decision in the approved lab
// runner. Its fresh extraction has no dependency on the development tree.
export function deliveryTrial(insert, release) {
  installMapping(insert, isolatedDelivery, release);
}

const source = path => readFileSync(new URL(path, import.meta.url), 'utf8')
    .replace(/^import .+\n/gm, '').replace(/^export /gm, '');

function mappingSource() {
  return source('./module-mappings.mjs').split('// Disposable author only.')[0]
    .replace("createRequire(new URL('../ilts-04/package.json', import.meta.url))",
      "process.getBuiltinModule('node:module').createRequire(trialBase)");
}

export function startupWorker({ mapping = mappingSource(), selective = false } = {}) {
  return inventoryWorker(chunkRegistration, mapping, selective);
}

// Both comparisons use the same request identity and delivery path.
// Only the older comparison supplies a release prepared in advance.
export function installMapping(insert, strategy, release = null) {
  concurrent(insert);
  const scripts = '../../skills/a11yquest-playwright/scripts/';
  // Worker lifetime does not change the first-visit strategy or parser.
  const reuse = release === 'guest';
  if (reuse) release = 'selective';
  const selective = release === 'selective' || release === 'synchronized';
  const inventoryMode = reuse ? 'guest' : selective ? 'budget' : release;
  const bounded = selective || release === 'inventory' || release === 'positions' || release === 'budget';
  const mapping = mappingSource();
  insert('interactive', 'export async function protectInteractive', [
    'let trialBase = import.meta.url;',
    "/* author */trialBase = new URL('../../../references/ilts-04/package.json', import.meta.url);",
    'function forecastTools() {',
    chunkRegistration.toString(), source(scripts + 'script-loading-operation.mjs'),
    mapping, predictions.toString(),
    ...(bounded ? [inventoryLimit.toString(), boundedInventory.toString(),
      'const inventory = counts => boundedInventory(' + JSON.stringify(startupWorker({ mapping, selective })) +
      ', trialBase, counts, ' + JSON.stringify(inventoryMode) + ');'] : []),
    'return { predictions, mappingReport, requestMapping' + (bounded ? ', inventory' : '') + ' };', '}',
    source(scripts + 'script-source-diagnostic.mjs'),
    strategy.toString(),
  ].join('\n'));
  insert('script-initiator', '      if (!url && top) {',
    '      if (!url && top) entry.stack = (' +
    snapshotStack.toString() + ')(doc, stack.callFrames);');
  insert('interactive', "  await context.route('**/*', async route => {",
    '  const trial = await ' + strategy.name + '(' + JSON.stringify(release) +
    ', start, initiators.native, counts, requireScope, styles, forecastTools());');
  insert('interactive', '      response ??= await read(target, kind, false, resourceProgress);',
    "      if (kind === 'script') trial.request(target.href);");
  insert('interactive', '/* scripts */      if (verifyScript) verifyScript(response);',
    '      trial.verify(target.href, kind, response);');
  insert('interactive', '      ids.confirm();', '      trial.confirm();');
  insert('static-styles', '/* dependency */      if (doc === current && !doc.sealed && !doc.imported && !doc.scripts.has(input) &&',
    "      if (doc === current && !doc.sealed && !doc.scripts.has(input) && this.isolatedSource(doc, input,\n" +
    "          diagnoseScriptSource(doc, current, input) === 'missing')) return;");
  // Match the expression exactly once, independently of the surrounding chain's indentation.
  insert('generate', ".replace(/^\\/\\* dependency \\*\\/([^\\n]*\\n)/gm, (_, line) => dependencies ? line : '')",
    ".replace(/^\\/\\* dependency \\*\\/([^\\n]*\\n)/gm, (_, line) => dependencies || file === 'static-styles.mjs' ? line : '')", '');
}
