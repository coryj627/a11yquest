# Matching intercepted responses to Chromium requests

[Milestone 6 plan](../unfamiliar-site-authoring.md#delivery-order) · [Issue #235](https://github.com/coryj627/a11yquest/issues/235) · [Earlier timing experiment](request-order.md) · [Guest rules](guest-permissions.md#direct-script-imports)

## Decision

In the offline header journey we could identify the exact request for both documents and both scripts before releasing their bytes. This required an extra step to connect a Playwright route to Chromium’s native IDs. A fresh ZIP established the same evidence independently.

Keep the public guest, approvals and generated runners unchanged. Two elements can share one request. An ID cannot establish how many elements will execute the code, whether the caller was authorized or whether the requested action succeeded. This experiment does not resolve the [earlier ambiguity about consumers](guest-permissions.md#browser-evidence-before-script-delivery).

## What supplied the identity

[Playwright’s route](https://playwright.dev/docs/api/class-route) supplies a [request object](https://playwright.dev/docs/api/class-request). Its public API in 1.66.0 did not expose Chromium’s ID. Chromium’s [Fetch protocol](https://github.com/ChromeDevTools/devtools-protocol/blob/master/pdl/domains/Fetch.pdl) provides two different identifiers on a pause. Its own `requestId` addresses the paused operation. Its optional `networkId` refers to the corresponding `Network.requestWillBeSent` record. An address or the order of the callbacks cannot establish that relationship.

The [offline comparison](../../../references/evaluation/request-order.trial.mjs) ran on Chromium 160.0.8195.19. When we paused and refused a script at the native request stage, Playwright saw zero script routes. That approach could skip checks. Moving the pause to the response stage let Playwright handle the request first.

| Offline case | Elements | Playwright script routes | Native script pauses | Delivered scripts |
| --- | ---: | ---: | ---: | ---: |
| Request pause, identical tags | 2 | 0 | 1 | 0 |
| Response pause, identical tags | 2 | 1 | 1 | 0 |
| Response pause, same URL with two request modes | 2 | 2 | 2 | 0 |

In the third case the second element used anonymous CORS. The test held both routes and supplied their empty responses in reverse order. Each pause carried the marker from its own route and a distinct network ID. The presence of an Origin header independently distinguished the two modes for scoring. It granted no permission. The production observer still rejects repeated addresses. This comparison tested only identification and withheld both scripts.

## Conditions for delivery

The [experimental handler](../../../references/evaluation/native-responses.mjs) runs in a disposable copy made before approval. Its scope is the header fixture’s main documents and direct script import. The original [interactive guard](../../../skills/a11yquest-playwright/scripts/interactive.mjs) and [caller observer](../../../skills/a11yquest-playwright/scripts/script-initiator.mjs) run in the guest and again in the extracted ZIP.

1. Keep the fresh, offline browser, blocked service workers, existing route checks, pinned synthetic transport, request limits and one-use permissions. Enable response pauses in the direct import observer’s session. Playwright sends an empty 403 with a random, single-use marker created by the host. There are no site bytes in this denial. No browser request is continued to the network.
2. Require the marker to identify one waiting route. Require the same URL, request type, GET, frame and current document. The original observer verifies the loader and rejects redirects, duplicate requests and stale evidence. Match the pause’s network ID to the observer’s actual record. Reject missing or reused IDs and missing or conflicting evidence immediately. A later report cannot reopen the decision.
3. A 250 ms experimental limit bounds an absent pause. An earlier scope stop, cancellation or page confirmation still wins. No retry or extension to gather missing caller evidence. The initial guest document still has its existing host read before navigation. Check the child’s identity before reading it.
4. Keep the existing source, literal call site, type, disposition, size, policy and replay digest checks. Recheck the active record and exact body object before sending the guarded headers and bytes once to the native pause ID. The placeholder marker is excluded. Chromium’s later response report must confirm the network ID, success and absence of the marker. This last check can stop confirmation but arrives too late to prevent delivery.
5. Require the same two verified evaluation refusals, the requested header link and the destination heading. Each test ZIP uses a fresh extraction, a rejected unapproved invocation, a separate run permission and new browser observations. The child checks that cookies and both storage areas start empty. No marker or browser ID from exploration supplies replay evidence.

## Observations

The first ordinary guest and ZIP each verified all four responses. In the first failure series the missing-pause case stopped on the existing pending script check before the timer fired. The test initially expected only the timer and failed. We retained that first result and checked both precise cutoffs separately. The [unit tests](../../../references/evaluation/native-responses.test.mjs) exercise expiry, cancellation, replaced documents, overlapping calls, cross-guest markers and post-delivery failures.

| Controlled change | Observed result |
| --- | --- |
| Missing, wrong or reused network ID, reused marker, repeated or absent pause, omitted or late browser report | Eight ZIPs stopped with two reads, only the parent script delivered and zero confirmed steps. A missing ID during exploration also prevented approval. |
| Same bytes with a computed import at another call site | Three pauses matched. The caller check withheld the child. A separate literal replay completed. |
| Changed child bytes or outstanding child response | Both stopped after three reads. Only the first document and parent reached the guest. |
| Changed destination heading | All four responses matched. Arrival failed with no confirmed action. |
| Response interceptor unavailable | The guest could receive only the empty denial, including its disposable marker. The ZIP stopped during setup after the original document read. No script was delivered. |

## Ordinary timing

**The native comparison failed its repeatability check.** Two explorations stopped during confirmation. Neither produced an approval or a ZIP. The immediate build also lost one replay on source verification. The counts below preserve those first attempts.

| Build | Completed explorations | Completed independent ZIPs | Median exploration | Median ZIP |
| --- | ---: | ---: | ---: | ---: |
| Immediate | 200/200 | 199/200 | 391 ms | 271 ms |
| Native response pause | 198/200 | 198/198 | 394 ms | 278 ms |

Five workers alternated 40 pairs each in 136.4 seconds on one machine. Medians cover completed runs, using browser time during exploration and elapsed time inside the replay runner. Installation time is excluded. All 198 eligible native ZIPs received separate permissions and made fresh observations. No replay was substituted for the two unsuccessful explorations.

The native build matched 798 pauses in exploration and 792 in replay before releasing the corresponding bytes. It recorded 796 and 792 final receipts respectively. On each interruption Playwright had observed both scripts and the guest had verified the import and two evaluation refusals. The independent observer had confirmed only two of three responses at the setup cutoff. The guest stopped before activating the link.

A separate control withheld only the imported script’s final report. Both exploration and an extracted ZIP reproduced the same stop with three matches and two receipts. This demonstrates a possible cause. The two ordinary runs cannot tell us whether a missing report arrived later. Their failure remains recorded. There is no evidence of a reliability gain or a safe interval to add to the cutoff.

The [#237 follow-up](receipt-timing.md) captures the first cutoff in new guests and checks whether the missing report arrives during a bounded observation. It leaves the two original failures intact.

## Reproduce

Use Node 24, pinned Playwright, Chromium and cached packages. From the repository root run the unit checks and both controlled comparisons, including [#233](https://github.com/coryj627/a11yquest/issues/233).

```sh
node --test references/evaluation/native-responses.test.mjs
A11YQUEST_VERIFY_INSTALL=1 node --test references/evaluation/request-order.trial.mjs
```

For the separate series use the [five-worker command](request-order.md#reproduce) with `A11YQUEST_ORDER_SERIES=native` in place of `A11YQUEST_ORDER_SERIES=1`. Count the per-guest outcomes separately. A native interruption fails the series. A classified immediate refusal still counts as a lost run. The synthetic brief, offline transport and disposable build require no public site or model access.
