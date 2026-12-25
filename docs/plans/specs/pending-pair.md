# Distinguishing overlapping script requests

[Milestone 6 plan](../unfamiliar-site-authoring.md#delivery-order) · [Issue #277](https://github.com/coryj627/a11yquest/issues/277) · [Original trial](live-preload.md) · [Separate observation](../unfamiliar-site-sessions.md#overlapping-script-measurement)

## Decision

**The overlap involved distinct addresses. Only one response hold was verified.** Keep the stop. Waiting longer could change which markers arrive, but time cannot supply permission for another file. Six pending requests do not establish six required dependencies.

## What was measured

A separately launched, disconnected browser had the same initial origin and paired preload checks as the limited trial. It could receive only the initial document and checked startup assets. The [diagnostic](../../../references/evaluation/pending-pair.mjs) withholds the first mapped route before a host lookup. It independently denies any script read without parser or preload attribution and prohibits a second document. Setup cannot confirm, so no interaction, approval or export is possible. No deadline was increased.

At the first stop the observer takes two inventories. The [guest ledger](../../../skills/a11yquest-playwright/scripts/script-media.mjs) tracks pending checks even before the browser identifies a response. The current [Chromium document](../../../skills/a11yquest-playwright/scripts/script-initiator.mjs) tracks distinct native request IDs. Only a [checked marker](../../../references/evaluation/native-responses.mjs) on the correct response, frame and request binds an intercepted route to that identity. Equal counts and matching addresses are insufficient.

| Initial page measurement | Count |
| --- | ---: |
| Confirmed responses including the paired preload | 39 |
| Pending script checks | 6 |
| Distinct pending route addresses | 6 |
| Native script requests without handoff or receipt | 6 |
| Verified native holds among those requests | 1 |
| Dynamic files read or handed off | 0 |

The existing guest matched the held request to one of two predictions. Its response and module registration are unknown. The separate comparison examines at most two pending requests from the same prediction snapshot after the visit. Six exceeded this bound, so it returned totals only. The other five could include different kinds of request. It would be incorrect to infer five more matches, five failed matches or five missing response notifications. Later events cannot update this measurement.

## Controls and limits

- The [offline checks](../../../references/evaluation/pending-pair.test.mjs) compared one requested file, two independently mapped files, a missing second marker, a computed caller and an unpredicted address. Losing a marker preserved the browser evidence for both calls while preventing the second route binding. Neither a different caller nor a different address passed. No dynamic host lookups occurred.
- An early fixture inserted the script before the load event. Withholding a lone file delayed load until the existing timeout. The first tests also overlooked the per-request DNS recheck in their expected count. The final fixtures trigger on load and check the initial lookup plus one recheck per dispatch. No browser or network limit changed.
- A separate disconnected rehearsal issued six requests, including four unpredicted addresses, and withheld five response markers. It reproduced six pending checks, six distinct native requests and one verified hold with zero dynamic reads. This is one possible explanation for the totals. It cannot identify the five public requests.
- The observer retains no addresses, source, stacks or IDs in its report. Production code, approvals and existing ZIPs are unchanged. The [earlier offline ZIP](live-preload.md#controls-and-reproduction) tested successful setup separately. This observation cannot qualify a journey for replay.

Use Node 24, Chromium and the project Playwright install. The checked-in tests require simulated transport.

```sh
A11YQUEST_VERIFY_INSTALL=1 node --test references/evaluation/pending-pair.test.mjs
```
