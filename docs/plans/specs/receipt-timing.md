# Timing of native response confirmations

[Milestone 6 plan](../unfamiliar-site-authoring.md#delivery-order) · [Issue #237](https://github.com/coryj627/a11yquest/issues/237) · [Original comparison](native-responses.md#ordinary-timing) · [Guest rules](guest-permissions.md#direct-script-imports)

## What happened in the original two visits

The two interruptions in [#235](https://github.com/coryj627/a11yquest/issues/235) remain unclassified beyond the original cutoff. The host had matched three requests before delivery. Playwright saw both scripts. The independent observer had verified only two of three responses when the guest checked setup. The first refusal ended the guest and its observer. The retained records contain no later timing evidence. They cannot distinguish a late report from one that never arrived.

The [new comparison](../../../references/evaluation/request-order.trial.mjs) records the count at the same check in fresh guests. It measures arrival at the host, including the time needed to verify the report. It cannot tell when Chromium generated an event. An observation window can establish that a report arrived late or that none was verified within the window. Silence cannot establish permanent loss.

## Decision

A fresh guest reproduced the gap without an injected delay. Chromium’s report for the outstanding script reached the host during shutdown, 622 microseconds after the diagnostic listener started. That visit remained interrupted. This establishes one instance of late delivery. The historical cases lack that evidence.

Keep the bounded wait in the offline experiment. It recovered verified reports in the controlled comparison. Neither build needed it during the ordinary paired runs, so there is no measured reliability improvement or basis for a general timeout. No production guest, existing approval, runner fingerprint or export policy changed.

## What may wait

The [native response handler](../../../references/evaluation/native-responses.mjs) still requires the exact Playwright route, single-use marker, Chromium network ID, active document, approved caller and original bytes before delivery. The [timing code](../../../references/evaluation/receipt-timing.mjs) adds one optional check after delivery, only in disposable builds of the header journey. It adds no new request, permission or retry.

1. Run the original setup checks first, including arrival, script and stylesheet completion, background activity and two verified evaluation refusals. A missing pause, incomplete host read or changed file still stops at its original check.
2. Require three matched requests, two independent receipts, one verified import and two script responses. Only one script receipt may remain. Require the exact Playwright request object to have received a successful response without the marker. Recheck the network ID, original document, sent bytes and observer record. An address alone cannot qualify.
3. Save the first receipt count and start one 10 ms monotonic window. This limit applies only to the experiment. The ordinary operation and journey deadlines remain active. No action may proceed during the window.
4. Require a matching response accepted by both the script observer and native response handler. Recheck the clock and document before resuming. Another request, conflict, failed load, cancellation, session close, expiry or missing evidence stops the attempt. A timer can only end the wait. Remove the temporary listeners and timer.
5. The measurement build always preserves the original stop after observing a gap. The synchronization build may resume only on timely verified evidence. It repeats the native and guest checks before clearing the observer. Later action and destination checks cannot open another window.

Each exploration uses a new offline guest, a one-use decision and empty guest storage. Only a completed exploration is eligible for approval. The [ZIP checks](../../../references/playwright/zip.mjs) verify the archive and inventory, refuse launch without permission and run once in a fresh extraction. The ZIP has to observe its own responses. It cannot borrow the first guest’s timing or approval.

## Controlled evidence

The host can retain the observer’s copy of a real child report and release it on the next event loop turn after the cutoff. The browser still receives the original response. The controls do not invent a successful report. When a measurement visit stops, a separate successful exploration supplies the ZIP used to test that build.

| Condition | Result |
| --- | --- |
| Matching report after the cutoff | Both builds recorded two verified receipts at the cutoff. The measurement guest and ZIP stopped. The synchronization guest and ZIP each independently confirmed the third receipt, activated the header link and verified the destination. |
| No report within the window | Both ZIPs and the synchronized exploration stopped before the link action. |
| Duplicate or invalid report | Replay stopped on conflict or kept the original response refusal. A duplicate could not confirm the step. |
| Client disconnected at the cutoff | The guest cancelled before acting, with zero confirmed steps and no approval. |
| Changed child bytes or outstanding response | Replay withheld the child without opening the window. |
| Different destination heading | Setup completed with a delayed receipt. All four responses matched. Replay failed at arrival. |

[Unit checks](../../../references/evaluation/receipt-timing.test.mjs) also cover replacement documents, a different request with the same address, competing activity, closure, expiry at exactly 10 ms and a callback that resumes too late. The first decision survives a report after cleanup.

## Ordinary timing

The first series used two workers alongside the regular tests. Each build completed 80 explorations and 80 fresh ZIPs. No visit or replay opened the window. These observations exercise the ordinary path only.

A separate four-worker sample ran 400 more measurement explorations without authorizing plans or ZIPs. All completed with four matched responses each. None reached the cutoff with a missing receipt. Both of these samples ran alongside other local tests. They are separate from the five-worker comparison below.

The five-worker comparison ran separately for 133.6 seconds. Workers alternated build order. Both builds completed all four reads, two blocked evaluations, the verified import, header action and arrival in every exploration and fresh ZIP. Neither reached setup confirmation with an outstanding receipt.

| Build | Explorations | Independent ZIPs | Median exploration | Median ZIP |
| --- | ---: | ---: | ---: | ---: |
| Measure and keep the stop | 200/200 | 200/200 | 399.5 ms | 270 ms |
| Allow a verified receipt within 10 ms | 200/200 | 200/200 | 399.5 ms | 273 ms |

Medians cover browser work in exploration and time inside the replay runner. They exclude installation. Since the wait did not open, the difference between the medians cannot measure its cost.

### Listening only after the stop

Extra instrumentation can affect event ordering. A final five-worker sample used the immediate native decision without the added Playwright response listener or synchronization. Only after the guest aborted did the test listen for the next response report during normal shutdown. It never delayed closure, retried, approved a plan or ran a ZIP.

Of 500 explorations, 499 completed and one stopped. In that visit Playwright had observed both scripts. Three requests had matched and two receipts were verified. The next report on the same session matched the outstanding network ID, frame, script type, URL and successful status. The 622 microseconds measure time from starting the shutdown observation to seeing the report. The original cutoff was earlier. The report supplied diagnostic evidence only. The count stayed at two, no link action ran and no approval was available.

The controlled shutdown test also checks a withheld report. If the guest closes first, the only conclusion is that the observer saw no matching report before shutdown. This sample and the paired comparison used different guests. Neither can show that the synchronized build would have recovered this particular visit.

## Reproduce

Use Node 24, the pinned Playwright installation, Chromium and cached packages. From the repository root run the unit tests and offline browser comparisons.

```sh
node --test references/evaluation/receipt-timing.test.mjs
A11YQUEST_VERIFY_INSTALL=1 node --test references/evaluation/request-order.trial.mjs
```

For ordinary timing use the [five-worker command](request-order.md#reproduce) with `A11YQUEST_ORDER_SERIES=receipts` in place of `A11YQUEST_ORDER_SERIES=1`. Each worker runs 40 pairs in alternating order. Read the per-visit and per-replay outcomes separately. A verified late receipt in the measurement build is an expected interruption and never counts as a completed journey. A synchronization interruption fails the comparison. The tests use synthetic DNS and response bodies. No public journey, author data or model call is involved.

For the two-worker sample use the same command with only two worker files and concurrency two. For exploration alone use four worker files, concurrency four, `A11YQUEST_ORDER_SERIES=observe` and `--test-name-pattern='observation only'`. Each worker in that sample runs 100 guests.

For shutdown observation use five worker files, concurrency five, `A11YQUEST_ORDER_SERIES=shutdown` and `--test-name-pattern='observation only'`. Count any interrupted visit separately even when the test succeeds in recording it.
