# Opening Blog with a third-party script blocked

[Milestone 6 plan](../unfamiliar-site-authoring.md#delivery-order) · [Issue #241](https://github.com/coryj627/a11yquest/issues/241) · [Concurrent build](concurrent-build.md) · [Script failure limits](guest-permissions.md#recovery-with-a-script-withheld)

## Decision

The intact ilovethunderstorms.com build could open Blog offline with the external script blocked on both pages. Chromium also tried to fetch navigation data after the click. When the test refused that request, the app itself navigated to the full Blog document. The test never sent a second click, supplied a replacement script or navigated directly to the destination.

**Keep the ordinary stop.** The comparison required a trusted build, a separate rule for observing failures and advance knowledge of a specific set of blocked background requests. The ordinary guest still lacks enough evidence to accept a script failure on an unfamiliar site. No production guard, generated runner, grant or export format changed.

## First attempts

Use the header Blog link from [#239](concurrent-build.md). For this comparison the test author added “Stop when the main heading reads ‘All blog posts’” from the actual emitted Blog document. The link and destination heading differ. This supplied a precise independent check without changing either page.

| Experiment | Observation |
| --- | --- |
| Earlier origin check | The full homepage stopped at an external script preload. With the hint removed, the application still requested that script. |
| Abort only that address, keeping the #239 response observer | Both the intact homepage exploration and a separate ZIP stopped during setup. The observer encountered a failed route without a matching delivery. Each attempted one refusal and confirmed zero actions. |
| First offline diagnostic with immediate confirmation | Exploration verified the click and arrival. The first ZIP stopped before the click with nine first-party confirmations and four background refusals observed. The missing evidence could not be classified as late or absent. |
| Separate bounded diagnostic | A fresh exploration and ZIP each saw five homepage prefetches, a transition fetch and seven Blog prefetches. Both verified the click and arrival. The original interruption stands. |

The first stopped exploration supplied no approval. The ZIP in the abort-only comparison came from a separately approved control using the original header, eight assets and a small destination with the required heading. That control completed on its own in exploration and replay. Its result says nothing about full startup.

## What each run had to prove

The [opt-in trial](../../../references/evaluation/blocked-external.trial.mjs) works on [disposable copies](../../../references/evaluation/guest-trial.mjs) before review. It keeps the original inline bootstrap, external hint, scripts, styles and destination HTML. Only the test worker supplies the local pages and simulated DNS and HTTPS under one synthetic origin. Each guest starts with an empty browser context, offline networking, blocked service workers and downloads disabled. No public requests, credentials, model calls, rebuild or deployment were needed.

1. Read two fixed documents and the bounded [local inventory](deployed-assets.md) from one owner build. Parse declarations inertly. Check the build binding again before each visit. Restrict delivery by document, address, type and content digest. Match all 17 first-party responses with the [native observer](native-responses.md), including two documents, 13 script deliveries and two stylesheet deliveries. The same files can load on both pages. A missing response receipt still stops confirmation.
2. Keep the external script outside the first-party response interceptor. Abort the exact parser preload before any host read on each page. Require its Playwright failure by request object, Chromium failure by distinct request ID for the current frame and loader, no external response and one observed trusted script-element error for that address. Keep other observable errors fatal. The clicks and element errors are separate observations from the network events.
3. Refuse every router data request before dispatch. Check the GET, same origin, route in that document’s links, query shape, router headers, phase, uniqueness and failure. Only a trusted header click may precede the single transition fetch for Blog. An unsaved measurement fixes digests of the denied sets before each worker creates the experimental guest. Approved code binds both digests for independent replay. A digest match grants no access.
4. At each document, wait only for the required refusal evidence, up to one second within the existing journey deadline. Missing, surplus or changed evidence stops the run. The timer cannot complete a check. Verify the scoped link, one trusted click, the exact new address `/blog` and the single visible level-one heading named “All blog posts”. Network counts alone cannot confirm the step.
5. Require a new approval after successful exploration. Check the downloaded ZIP digest and inventory, extract separately, install from the offline cache and verify that execution without permission fails. Grant one visit in a fresh process. The test worker supplies the fixture outside the archive. Replay uses its own browser observations and reports. No raw owner documents, asset bodies or external URL were in the ZIP.

## Repeated comparison

Four workers each ran one unsaved measurement and ten independent pairs. Exclude the four measurements and the separate controls. Times cover browser work only and exclude installation.

| Stage | Verified | First-party responses matched | Median | Range |
| --- | ---: | ---: | ---: | ---: |
| Exploration | 40/40 | 680/680 | 521.5 ms | 491–566 ms |
| Extracted ZIP | 40/40 | 680/680 | 354.5 ms | 336–391 ms |

Every completed visit recorded two denied script loads, two matching network failures, two visible script-element error events and 13 refused router requests. None of those refusals was a successful response. The ordinary fatal-stop count alone would omit that information.

## Failure controls

| Change | Observed stop |
| --- | --- |
| Omit the independent fixture from replay | Before any read. |
| Change the expected homepage refusal set | Exploration stopped before the click with no approval. |
| Withhold Chromium’s script failure report | The deadline expired despite a Playwright failure and an element error. |
| Add an unrelated external script or throw an unrelated exception | Each stopped setup. |
| Cancel the click or direct it elsewhere | Neither reached a new document. The unapproved destination received no read. |
| Keep the correct address and change the accessible heading | All 17 responses matched. Replay confirmed zero actions. |
| Change one byte sequence in either document or a script | The document digest or existing script integrity check stopped replay before delivery of the changed file. |

The first attempt to inject browser faults did not apply them. Four controls completed unexpectedly. The corrected worker awaits Playwright initialization before navigation. A separate test initially expected the diagnostic to detect a changed script first. The existing script check had already stopped it. The assertion now requires that earlier stop.

## Limits

A window listener cannot see every component failure. [#211](guest-permissions.md#recovery-with-a-script-withheld) demonstrated identical visible reports with different underlying errors. Here the trusted script error and the failed preload agree on the address. This cannot prove that one network request accounts for every element failure. The fixed routes, viewport, query sets and build are experimental constraints. A live service, different build, keyboard activation, screen reader behavior and functionality outside this journey remain unmeasured.

## Reproduce

Use Node 24, the pinned Playwright installation and Chromium, cached packages and the trusted local Next.js production output for this layout. Set `A11YQUEST_BLOCKED_BUILD` to the absolute path of that unchanged `.next` directory. This opts into executing the selected local build in isolated Chromium. Without it the trial skips.

```sh
export A11YQUEST_VERIFY_INSTALL=1
node --test references/evaluation/blocked-external.trial.mjs
```

For the separate four-worker series, run from the repository root with the same environment. Each worker skips the abort-only control and reports ten pairs. Count outcomes separately from test totals.

```sh
lab=$(mktemp -d)
for worker in 1 2 3 4
do
  printf "import '%s/references/evaluation/blocked-external.trial.mjs'\n" "$PWD" > "$lab/trial-$worker.mjs"
done
A11YQUEST_BLOCKED_SERIES=1 node --test --test-concurrency=4 "$lab"/trial-*.mjs
```
