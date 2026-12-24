# Concurrent script and stylesheet verification

[Milestone 6 plan](../unfamiliar-site-authoring.md#delivery-order) · [Issue #239](https://github.com/coryj627/a11yquest/issues/239) · [Build inventory](deployed-assets.md) · [Native request IDs](native-responses.md) · [Receipt timing](receipt-timing.md)

## Decision

Keep the native observer in the offline trial. It linked seven concurrent scripts and one stylesheet to the correct responses in fresh guests and independent ZIPs, including when the browser requested the files in reverse order. The complete ilovethunderstorms.com homepage still stopped at a cross-origin script. Its application code requested the same address even after the preload hint was removed. No change to the public guest, approved runners, grants or export policy follows from these results.

## What the guest reached

Use the header navigation to open Blog. The [trial](../../../references/evaluation/concurrent-build.trial.mjs) loads the owner's existing Next.js production output at a synthetic origin. DNS and HTTPS are simulated, and Chromium stays offline. The two homepage observations have no approval or replay. Each observation starts over.

| Document | First result |
| --- | --- |
| Original emitted HTML | The parser requested an external script. Only the document had been read. The origin check stopped setup before the link action. |
| Same HTML with one external script preload removed in memory | The observer confirmed the document and all eight first-party files. Application code then requested the same external script. The same origin check stopped setup. |
| Separate resource fixture | The original header, seven active external script files and one stylesheet ran against a synthetic Blog destination. The guest followed the header link and verified the destination heading. |

No connection to the third party was made. The reduced document omits the application's inline bootstrap, preload hints and other page content. Its small inline check rejects existing cookies or local or session storage, then writes disposable markers. It tests concurrent loading and the visible link journey. It cannot attest to full application startup, a live deployment, keyboard access or screen reader behavior. The earlier [public visit](deployed-assets.md#results) stands separately.

## How the checks work

1. Read a trusted local output using the [bounded inventory](../../../references/evaluation/deployed-assets.mjs). Parse the emitted document inertly with JavaScript disabled. Select active declarations from the enumerated files. Check UTF-8 round trips against the original bytes. Freeze the document, build metadata and all chunk digests, including unused files. Recheck that binding before every exploration and replay. A page address never selects a filesystem path to read.
2. Use [disposable copies](../../../references/evaluation/guest-trial.mjs) before review. Extend the [native observer](../../../references/evaluation/native-responses.mjs) to include CSS on this fixture. A stylesheet cannot supply a script identity. Keep the empty denial, unique response marker, exact browser request, active frame and loader, source, type, body and policy checks. The simulated server uses explicit UTF-8 media types and inline disposition to exercise both declaration and replay checks. These headers are test inputs.
3. Record Chromium request order, host reads, synthetic reply order, attempted deliveries, browser reports and independently measured bodies separately. Peak overlap counts requests awaiting their first response report. For reverse delivery, queue all eight synthetic replies and release them in reverse host read order. The browser controls subsequent event order. No extra wait, retry or extension changes the guest's setup decision.
4. Each success requires the exact eight assets once each, ten matched requests and ten confirmations including both documents, zero blocked requests, a verified header action and arrival. Reordering cannot replace a missing file. The test compares observed bodies separately from the runner's authorization checks. Missing evidence fails the comparison.
5. Only a completed guest may supply a reviewed plan. For every replay, [verify the ZIP digest and inventory](../../../references/playwright/zip.mjs), check that the archive excludes the build files and external hint address, and use a fresh extraction. Install the fixture transport in the test worker outside the archive. Verify refusal without authorization, then grant one replay. The new browser has to make its own requests, match its own IDs, verify approved assets and check the destination.

### Measuring browser bodies

The first exploratory and ZIP checks reported successful navigation but Playwright returned empty bodies for all eight assets on this two-stage interception path. They provided no independent byte matches. A separate diagnostic used Chromium's [Network.getResponseBody](https://chromedevtools.github.io/devtools-protocol/tot/Network/#method-getResponseBody) after loading finished for each request ID. Five bodies matched. The three files containing non-ASCII characters differed when decoded without a declared encoding. With explicit UTF-8 and the original observer buffer settings, all eight matched. The measurement compares UTF-8 content or decoded base64 against the original file digest. It does not establish the wire encoding of a live response.

## Repeated comparison

Four workers each ran ten pairs while other local tests were running. Each alternated the starting order. Every ZIP used the opposite declaration order and reply schedule from its own exploration. The table groups pairs by exploration. Times are medians for browser work and exclude installation.

| Exploration schedule | Explorations | Independent ZIPs | Exploration | ZIP |
| --- | ---: | ---: | ---: | ---: |
| CSS first, immediate replies | 20/20 | 20/20 | 402 ms | 227 ms |
| CSS last, reversed replies | 20/20 | 20/20 | 402 ms | 232.5 ms |

All 80 runs reached eight concurrent asset requests. All 800 responses were confirmed, with 640 exact asset body matches. Chromium reported 37 distinct asset response orders. In 38 of 40 pairs the ZIP received a different report order from the original guest.

A second four-worker series after the other tests finished completed another 40 explorations and 40 independent ZIPs. Median times were 378 ms for exploration and 220 ms for replay. All eight requests overlapped in each run. All 640 asset bodies matched. Chromium reported 38 different response orders in this series.

Across both series the 80 pairs produced 51 distinct report orders and 1,280 exact body matches. In 78 pairs the ZIP received reports in a different order from its guest. These observations establish feasibility for this build and workload. They do not rule out late reports on other visits.

## Separate controls

| Change against a saved plan | Expected and observed result |
| --- | --- |
| Keep the markup and reverse only the host replies | The fresh ZIP completed. |
| Reverse the declaration order and reply immediately | Chromium reversed its requests. The fresh ZIP completed. |
| Append one space to a script or to the stylesheet | Each ZIP stopped before sending the altered file to Chromium. |
| Swap two valid script bodies | Neither swapped file was sent. Other approved work could already be in flight. |
| Replace one declared script or stylesheet address | Each unapproved address stopped before its host read. |
| Replace only the destination heading | All ten responses matched. Arrival failed with no confirmed action. |

The [identity tests](../../../references/evaluation/native-responses.test.mjs) also check a stale document, a wrong type, swapped network IDs and an absent CSS receipt. No withheld response or matching address supplies permission.

## Reproduce

Use Node 24, the pinned Playwright installation, Chromium and cached packages. Set `A11YQUEST_CONCURRENT_BUILD` to the absolute path of the trusted local `.next` directory for this layout. This opts into executing the selected owner scripts inside the disposable offline guests. Without it the browser trial skips. Leave the build unchanged.

```sh
export A11YQUEST_VERIFY_INSTALL=1
node --test references/evaluation/native-responses.test.mjs references/evaluation/concurrent-build.trial.mjs
```

Run the separate four-worker comparison from the repository root with the same environment.

```sh
lab=$(mktemp -d)
for worker in 1 2 3 4
do
  printf "import '%s/references/evaluation/concurrent-build.trial.mjs'\n" "$PWD" > "$lab/trial-$worker.mjs"
done
A11YQUEST_CONCURRENT_SERIES=1 node --test --test-concurrency=4 "$lab"/trial-*.mjs
```

Count guest and ZIP outcomes separately from test passes. The controlled refusals are expected interruptions. The trial needs no public traffic, site rebuild, credentials, AI call or deployment.
