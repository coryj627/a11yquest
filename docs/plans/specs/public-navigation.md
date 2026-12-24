# Predicting mixed link behavior from public browser evidence

[Milestone 6 plan](../unfamiliar-site-authoring.md#delivery-order) · [Issue #251](https://github.com/coryj627/a11yquest/issues/251) · [Previous comparison](mixed-navigation.md) · [Offline trial](../../../references/evaluation/blocked-external.trial.mjs)

## Decision

The guest correctly predicted all three behaviors on the two frozen Next.js 16.5.1 menus without a server manifest. A page can describe its components, and Chromium can show which listeners are attached. Neither establishes what a click will do. A parent listener changed the result even though all checks on the links themselves still passed. The independent transition check caught both cases before a destination read.

Keep this in the offline trial. The method depends on a specific client bundle format, server-rendered header, three visible links, Chromium listener reports and the framework’s browser history layout. These observations do not establish framework identity, safety of unfamiliar scripts, keyboard access or general support for public sites. No production code, approval, replay format or network policy changed.

## What counts as evidence

Use the [same two menus and six tasks](mixed-navigation.md#comparison). Labels, order and paths stay fixed while the roles rotate. Only the assertions know the expected roles. Each attempt has one approved header click and one exact destination and level-one heading. Require correct predictions on **both** documents, a fresh replay with the same checks and no confirmed action on a conflicting replay.

1. The [response reader](../../../references/evaluation/deployed-assets.mjs) uses a separate directory containing only public HTML and declared JavaScript. Each trial pins its starting and target documents and six scripts from these bytes. No application source, build ID file, manifest, source map, module allowlist, expected requests or calibration visit supplies a prediction. The lab still knows and verifies the approved response bytes in advance.
2. Hold background traffic while the guest observes the current document, visible links, embedded component records and browser history in an isolated world. Keep the existing one-second deadline. Compare the payload and ordered addresses to the verified HTML. Reject incomplete, duplicate or conflicting evidence.
3. The [public comparison](../../../references/evaluation/public-navigation.mjs) resolves the two client links to a single public import. Match its address and hash to a script Chromium received and parsed in this document. Use Playwright’s existing parser on the delivered bytes to check a literal registration and the relevant property names. This check never runs the source or fetches a new script. Even inert code can contain the same names.
4. Ask Chromium for the listeners on each header anchor. Match its path to the observation. The literal anchor must have no direct listener. The two client anchors must each have one click listener at the same position in verified external code. The listener location alone cannot separate the router variants. Predict prefetch for the default client link and require an explicit false flag for the other. Reject other menu shapes. Include the component, payload, listener location, addresses and kinds in the reviewed digests.
5. Refuse all router requests before host lookup. Require the exact predicted prefetch on each page and browser confirmation of each refusal. At the trusted click require Chromium’s same-frame, same-tab anchor navigation to the approved address for the ordinary link. For either router require the matching refused transition from the original history state. No absent request or timeout can turn one behavior into another. Check the actual document, heading and all 14 first-party request identities and response bodies.
6. Verify the ZIP, extract it separately, install offline and check refusal without a grant. A fresh, separately authorized guest must reconstruct the evidence and agree with the approval. Both contexts start empty. Neither the response directory nor its bodies are packaged. No live site, model call or public interaction was involved.

## First attempts

- All six visible-anchor comparisons predicted three prefetches and observed one. All stopped before clicking. With the private module mapping removed, the old component check also stopped six times before clicking. Chromium showed the same direct listener position on both router links and none on the ordinary link in each case.
- The first three public predictions completed exploration on the rotated menu. All three ZIPs failed to start the check because export stripped the parser loader import. These produced no verified replay. Resolving the installed parser separately in each disposable environment fixed startup.
- The next six pairs completed. Two negative tests expected a click but stopped earlier because their injected direct listeners were now visible. Keep those early stops and test a parent listener separately to exercise the transition check after the click.

## Results

An initial development series completed 48 explorations and 48 independent ZIPs. After tightening the registration, listener range and response checks, two final series each completed 48/48 explorations and 48/48 ZIPs, including a repeat from a separately staged, byte-identical copy. Half the pairs in each series used fresh query values. The eight HTML documents had identical header markup.

| Behavior | Explorations per final series | ZIPs per final series | Refused requests per visit | Median exploration, last series | Median ZIP, last series |
| --- | ---: | ---: | ---: | ---: | ---: |
| Ordinary anchor | 16/16 | 16/16 | 2 | 646 ms | 577 ms |
| Default router | 16/16 | 16/16 | 3 | 771.5 ms | 672 ms |
| Router with prefetch disabled | 16/16 | 16/16 | 3 | 679.5 ms | 635.5 ms |

Across the two final series, 192 trusted clicks produced 2,688 matching first-party responses and 512 verified refusals. Only the default router link prefetched, once per document. Both router link types produced a transition at click time. Timings cover browser work under concurrent load and exclude installation.

All 20 separate negative ZIP controls stopped with zero confirmed actions. They included the [previous 15 controls](mixed-navigation.md) and five additions. Removing the listener report stopped before clicking. Moving both reported listener positions together preserved agreement between the links but failed the saved review. Changing only a destination listener stopped after all 14 responses. On each router variant a parent listener prevented the transition without changing the direct listener reports. The click occurred, but the guest refused to read the destination. These controls, the development series and first attempts are excluded from the table.

## Reproduce

Use Node 24, Chromium, the repository’s installed Playwright dependencies and an offline npm cache. Run from the repository root. Set `pages` to an absolute directory with `original` and `rotated` subdirectories. Each contains `index.html`, `coast.html`, `forest.html`, `desert.html` and the six declared scripts at their public paths below `_next/static/chunks/`. Use only the trusted offline test responses.

For an optional reconstruction from the [earlier lab](mixed-navigation.md#reproduce), keep `lab` pointing to its two generated sites. Stage only the response bodies. This step uses inert HTML parsing and can be done on another machine. Move only the resulting `pages` directory to the test environment.

```sh
pages=$(mktemp -d)
node --input-type=module - "$lab" "$pages" <<'NODE'
import assert from 'node:assert/strict';
import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from './references/ilts-04/node_modules/@playwright/test/index.mjs';
import { declarations } from './references/evaluation/deployed-assets.mjs';
const [, , lab, pages] = process.argv;
const browser = await chromium.launch();
try {
  const parser = await browser.newPage({ offline: true, javaScriptEnabled: false, serviceWorkers: 'block' });
  await parser.context().route('**/*', route => route.abort());
  for (const variant of ['original', 'rotated']) {
    const src = join(lab, variant, '.next');
    const dest = join(pages, variant);
    mkdirSync(join(dest, '_next/static/chunks'), { recursive: true });
    const paths = new Set();
    for (const route of ['index', 'coast', 'forest', 'desert']) {
      const file = route + '.html';
      copyFileSync(join(src, 'server/app', file), join(dest, file));
      const html = readFileSync(join(dest, file));
      for (const path of (await declarations(parser, html)).scripts) paths.add(path);
    }
    assert.equal(paths.size, 6);
    for (const path of paths) {
      assert.match(path, /^\/_next\/static\/chunks\/[\w-]+\.js$/);
      copyFileSync(join(src, path.slice('/_next/'.length)), join(dest, path));
    }
  }
} finally { await browser.close(); }
NODE
```

Run the controls with the response directory alone. The two unrelated application comparisons skip in this mode.

```sh
unset A11YQUEST_MIXED_BUILD A11YQUEST_CONTEXT_BUILD A11YQUEST_BLOCKED_BUILD A11YQUEST_BLOCKED_SERIES
export A11YQUEST_PUBLIC_PAGES="$pages" A11YQUEST_VERIFY_INSTALL=1
node --test references/evaluation/deployed-assets.test.mjs references/evaluation/mixed-navigation.test.mjs
node --test references/evaluation/blocked-external.trial.mjs
```

For one repeated series, check for 48 pairs across four workers. The second pair for each task varies the query values separately in exploration and replay.

```sh
workers=$(mktemp -d)
for worker in 1 2 3 4
do
  printf "import '%s/references/evaluation/blocked-external.trial.mjs'\n" "$PWD" > "$workers/trial-$worker.mjs"
done
A11YQUEST_BLOCKED_SERIES=1 node --test --test-name-pattern='with public evidence' --test-concurrency=4 "$workers"/trial-*.mjs
unset A11YQUEST_PUBLIC_PAGES
```
