# Finishing startup checks after a dynamic request

[Milestone 6 plan](../unfamiliar-site-authoring.md#delivery-order) · [Issue #307](https://github.com/coryj627/a11yquest/issues/307) · [Original interruption](load-observation.md) · [Browser isolation](isolated-browser.md)

## Decision

**In 10 of 10 isolated comparisons, the guest could finish verifying work that was already underway.** Every original sample lacked one startup receipt. A bounded wait filled that gap and identified one exact call for the held request. No dynamic script was read or delivered. Keep the one-file live limit. The public result in #305 remains incomplete.

A browser receipt confirms delivery to a particular browser request. It cannot prove that a script finished executing. This experiment checks whether the original request has sufficient supporting evidence before a download. It says nothing about the contents or behavior of a withheld file.

## Scope and acceptance criteria

1. Compare the [original cutoff](../../../references/evaluation/load-observation.mjs) and [bounded check](../../../references/evaluation/startup-sync.mjs) in separate, fresh disconnected Chromium containers with simulated DNS and HTTPS. Keep the original sample at the first dynamic request, including the incomplete inventory. Do not update it with later evidence.
2. Freeze admission at that request. A startup script must already have passed the original declaration, native hold, response and fingerprint checks. A verified buffer entering the bounded parser queue or waiting for a browser receipt qualifies. An address, unfinished host read or new request cannot join. Reject additional traffic, changes to document, frame, loader, request identity or bytes, duplicate ownership, failed loading and cancellation.
3. Allow at most 250 ms from the first dynamic notification, matching the existing native hold ceiling. This is an experimental upper bound. Never restart a route, worker or overall deadline. Keep the existing [worker budgets](lean-inventory.md). Recheck the clock before handoff and after comparing positions. A timer can only stop the observation.
4. Require the original one-file prediction and native binding. Reuse the original request's stack, full registration and receipt checks, separate loader and [position comparison](../../../references/evaluation/first-visit.mjs). Exactly one call must match. No later source may supply a new caller. The comparison ends the guest even on a match. The [independent denial before lookup](../../../references/evaluation/pending-pair.mjs) remains in force.
5. Check the complete simulated read list, DNS, connections, browser closure, zero dynamic handoffs and zero approved or completed actions on every run. No public visit, model call, ZIP or replay. Production and replay code remain unchanged.

Chromium reports request IDs and receipts. The existing worker verifies registrations. Neither operation records which exact startup responses had passed verification at the first request. The experiment records those buffers and their fingerprints in memory and uses existing events to finish the comparison. It adds no fixed delay to successful runs.

## Isolated results

The [series](../../../references/evaluation/startup-sync.trial.mjs) used 32 fresh browsers. The [fixture](../../../references/evaluation/startup-overlap.mjs) kept the last worker from returning to the guest until Chromium produced the dynamic hold. Each size had five pairs, alternating which arm ran first. The large case used seven generated large inputs totaling 1,124,818 bytes, 16 calls, 12 candidates and seven possible addresses. Only one dynamic request was in scope. The fixture reproduces counts and overlap, not a public application's behavior.

| Startup scripts | Receipts at request, both arms | Complete under original rule | Complete with bounded check | Median time to decision | Range |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 5 | 4 | 0/5 | 5/5 | 83.792 ms | 83.123–86.277 ms |
| 35 | 34 | 0/5 | 5/5 | 91.515 ms | 87.298–95.492 ms |

Times run from the host's initial request comparison to its decision, including the remaining parser work, receipt and position checks. They do not measure added latency on a public site. A separate delayed receipt after handoff verified in 3.755 ms.

| Refusal controls | Observed result |
| --- | --- |
| Additional script request or an original download still awaiting a response | Refused both. No new lookup or connection. |
| Changed bytes, identical copy in a different buffer, changed startup request ID or changed document loader | All four stopped before the outstanding handoff. |
| Loss of the observed document | Refused the changed context and preserved the original four-receipt sample independently of the native binding. |
| Cancellation | No late handoff or completed comparison. |
| Conflicting registration in the outstanding input | All startup receipts arrived. Ownership failed before position selection. |
| Missing startup receipt or missing dynamic hold | Both expired. No verified match. |

The timeout callbacks ran at 250.534 and 250.155 ms respectively. The clock checks prevent acceptance after the deadline even when callback scheduling runs late. The series used 20,192 ms of browser work and 21.7 seconds elapsed. All 492 simulated reads were initial documents or declared startup scripts. No public browser evidence was reused.

Earlier development runs of three, fourteen and two cases passed separately. The first 31-case series also passed. Review then identified that clearing the observed document discarded the first sample. A separate control reproduced that reporting failure. The comparison still stopped without releasing the outstanding script. The table reports a fresh series after preserving the first sample separately and adding the document-loss control.

## Verification

All 116 focused regression checks and 32 disconnected cases passed. Use Node 24, the existing Playwright installation and the [local container prerequisites](isolated-browser.md#reproduce). Run the two commands separately.

```sh
A11YQUEST_VERIFY_INSTALL=1 node --test references/evaluation/{native-responses,pending-pair,pending-six,lean-inventory,bounded-inventory}.test.mjs references/evaluation/load-observation.test.mjs
A11YQUEST_TEST_SECCOMP="$profile" A11YQUEST_VERIFY_INSTALL=1 \
  node --test references/evaluation/startup-sync.trial.mjs
```

A [separately authorized read-only observation](sync-observation.md) later completed the bounded check in one public guest. No additional request arrived during that wait. Any additional request still ends the comparison. Neither result authorizes a download.
