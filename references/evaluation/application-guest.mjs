// Operator experiment. No application bytes are acquired from a network.
import { randomUUID, hash } from 'node:crypto';
import { mkdirSync, mkdtempDisposableSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { chromium } from '../ilts-04/node_modules/@playwright/test/index.mjs';
import { temporary } from '../playwright/zip.mjs';
import { publicAddress } from '../../skills/a11yquest-playwright/scripts/public-guest.mjs';
import { archive } from '../ilts-04/export/archive.js';
import { capability, requirements, resolve, proposal } from '../../web/intent.mjs';
import { observe } from '../../web/observations.mjs';
import { dispatch, verifyTransition, confirmedStep } from '../../web/interaction.mjs';
import { unsafeGuestAction } from '../../skills/a11yquest-playwright/scripts/interactive.mjs';
import { application, checkStep, fingerprint, guest, ready } from './application-runtime.mjs';

export function preview(start, brief, responses) {
  const route = requirements(brief, start);
  if (route.problem || capability(route, 'Public', false, true) || route.stop || route.actions.length < 1 ||
      route.actions.length > 8 || route.actions.some(item => !['link', 'open', 'launcher'].includes(item.kind) ||
        item.nativeFrom !== undefined) || new Set(route.actions.map(item => item.name.toLowerCase())).size !== route.actions.length) {
    throw Error('Outside application journey');
  }
  const { digest } = application(start, responses);
  const expires = Date.now() + 300000;
  const key = fingerprint([randomUUID(), start, route, digest, expires]);
  let unused = true;
  return {
    start, route: structuredClone(route), digest, expires, key,
    async explore(approval) {
      if (!unused || approval !== key || Date.now() >= expires || application(start, responses).digest !== digest) {
        throw Error('Review required');
      }
      unused = false;
      const result = await guest(chromium, start, responses, undefined, async browser => {
        const { page } = browser;
        const steps = [];
        const signal = AbortSignal.timeout(30000);
        const options = { visit: randomUUID(), choices: true, requested: route.actions.map(a => a.name), signal };
        const first = route.actions[0];
        await ready(browser, { role: first.kind === 'launcher' ? 'button' : 'link', name: first.name });
        let evidence = await observe(page, options);
        const context = { initial: evidence.browserState?.value, steps, interactive: true };
        for (const intent of route.actions) {
          const choose = observation => resolve(intent, observation, route, 'Public', steps.at(-1), context);
          const decision = choose(evidence);
          if (decision.reason || decision.options.length !== 1) throw Error('Unresolved action');
          const step = proposal(intent, decision, 0);
          checkStep(step);
          const before = await observe(page, options);
          if (!isDeepStrictEqual(choose(before), decision)) throw Error('Changed control');
          await dispatch(browser, step, steps.at(-1), signal, () => {}, before, intent);
          evidence = await verifyTransition(browser, step, options, undefined, {}, false);
          steps.push(confirmedStep(before, evidence, step, intent, undefined, false));
        }
        return steps;
      });
      const review = fingerprint(result);
      return {
        ...structuredClone(result), review,
        bundle(approved) {
          if (approved !== review) throw Error('Plan review required');
          return bundle(result);
        },
      };
    },
  };
}

const source = path => readFileSync(new URL('../../' + path, import.meta.url));

// Ship the same action checks without the live host transport. No deployment
// files, raw observations, previous grants or local launch settings travel.
export function comparisonBundle(journey) {
  return bundle(journey, 'comparison');
}

export function onDemandBundle(journey) {
  return bundle(journey, 'on-demand');
}

function bundle(result, mode = 'application') {
  const pkg = JSON.parse(source('references/ilts-04/package.json'));
  delete pkg.scripts;
  const files = {
    'package.json': JSON.stringify(pkg),
    'package-lock.json': source('references/ilts-04/package-lock.json'),
    'journey.json': JSON.stringify(result, null, 2),
    'README.md': source('references/evaluation/' + mode + '-replay.md'),
  };
  const runners = [mode + '-replay'];
  if (mode !== 'application') runners.push('comparison-browser', 'first-party');
  if (mode === 'on-demand') {
    runners.push('on-demand-guest', 'router-page', 'return-link');
    if (result.scope.study === 'multipage') {
      runners.push('multipage-guest', 'multipage-assets', 'article-dependencies', 'external-refusals');
      if (result.coverage) files['README.md'] = result.coverage.notice + '\n\n' + files['README.md'];
    } else if (result.scope.study) runners.push('browser-declarations', 'public-requirements');
    if (result.scope.study === 'router') runners.push('router-records', 'router-evidence');
  }
  for (const name of ['isolated-launch', 'application-runtime', ...runners]) {
    const path = 'references/evaluation/' + name + '.mjs';
    files[path] = source(path);
  }
  const scripts = 'skills/a11yquest-playwright/scripts/';
  for (const name of ['interactive-actions', 'sealed-panel', 'heading-choice', 'dialog-action', 'dialog-launcher',
    'discovered', 'consequential']) {
    const path = scripts + name + '.mjs';
    files[path] = source(path);
  }
  files['references/playwright/zip.mjs'] = [
    "import { mkdtempDisposableSync } from 'node:fs';",
    "import { tmpdir } from 'node:os';",
    "import { join } from 'node:path';",
    'export ' + temporary.toString(),
  ].join('\n');
  files[scripts + 'public-guest.mjs'] = [
    "import { isIP } from 'node:net';",
    "const unavailable = () => Error('Invalid address');",
    'export ' + publicAddress.toString(),
  ].join('\n');
  files[scripts + 'interactive.mjs'] = [
    "import { consequential } from './consequential.mjs';",
    'export const nativeDialogs = new WeakMap();',
    'export ' + unsafeGuestAction.toString(),
  ].join('\n');
  const staging = mkdtempDisposableSync(join(tmpdir(), 'application-'));
  try {
    const inventory = Object.keys(files).sort();
    for (const name of inventory) {
      const path = join(staging.path, name);
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, files[name], { flag: 'wx', mode: 0o600 });
    }
    const bytes = archive(staging.path, inventory, 'zip');
    return { filename: 'application.zip', bytes, inventory, sha256: hash('sha256', bytes), review: fingerprint(result) };
  } finally { staging.remove(); }
}
