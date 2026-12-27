# Bounded startup verification on the initial page

[Milestone 6 plan](../unfamiliar-site-authoring.md#delivery-order) · [Issue #309](https://github.com/coryj627/a11yquest/issues/309) · [Session record](../unfamiliar-site-sessions.md#bounded-startup-verification) · [Isolated comparison](startup-sync.md) · [Previous public stop](load-observation.md)

## Decision

**The guest verified the first dynamic request in 104.992 ms with no additional request during the wait.** At that request only 34 of 35 startup scripts had confirmed receipts. All 35 had already passed the host's admission checks. The last one finished, Chromium confirmed its receipt, and the complete inventory supported exactly one match for the original call.

The guest stopped with the dynamic file withheld. The result establishes which call requested the file. Its contents, registration, behavior, navigation and replay remain untested on this visit. Keep the one-file live limit and the independent block on dynamic downloads.

## Scope and acceptance criteria

1. Preserve the original instructions privately and match the first header action to the full preview. Use one fresh [disconnected browser](isolated-browser.md) through the restricted host. Allow only the initial document and eligible original assets. No interaction, subsequent navigation, model use or retry.
2. Use the [bounded comparison](../../../references/evaluation/startup-sync.mjs) in a disposable copy scoped to the authorized origin. At the first dynamic notification retain the initial inventory, comparison and timing. Preserve the original stack and bind the intercepted route independently to the browser request. Keep earlier visits separate.
3. Freeze the verified input set and allow at most 250 ms for work already admitted. Keep all existing parser and guest deadlines. Stop on any additional browser request during the wait, changed source, failed check, cancellation or expiry. Require the same document, loader, requests and bytes.
4. Require every startup receipt, complete registration coverage with a separate loader and one exact position match. Stop even on success. Independently block dynamic reads [before host lookup](../../../references/evaluation/pending-pair.mjs). Compare host reads, handoffs, receipts and holds. Keep raw evidence local.

## One public attempt

| Evidence | At first dynamic notification | At the stop |
| --- | ---: | ---: |
| Startup script handoffs and receipts | 34 of 35 | 35 of 35 |
| Classified registration scripts | 33 | 34 |
| Total host reads | 39 | 39 |
| Confirmed browser responses | 38 | 39 |
| Native response pauses | 39 | 40 |
| First dynamic request bound to its route | No | Yes |
| Full call comparison | Incomplete inventory | 1 exact match |

The initial sample took 0.117 ms and remains incomplete. The 104.992 ms decision time includes that sample. All seven large-input workers had started by the first request. They processed 1,124,818 bytes in 1,159 ms of total worker time across page load. The browser recorded 2,274 ms of work. These durations overlap.

The initial and completed predictions each had 16 calls, 12 candidates and seven possible addresses. Only one dynamic request was observed. The stop therefore says nothing about whether more files would have been requested later. The earlier [34-of-35 interruption](load-observation.md) still stands.

All 39 reads were accounted for by one document, three stylesheets and 35 declared scripts including the checked preload. No lookup or read started during the wait. The final pause without a delivered response belonged to the held dynamic request. No original script remained outstanding. **Zero dynamic files were read or delivered.** There was no click, approval, saved revision, ZIP or replay.

## Verification

Before the visit, three disconnected rehearsals used generated scripts and simulated DNS and HTTPS. Each retained the first 34-of-35 sample. A verified outstanding input completed in 101.014 ms. An additional script request stopped the comparison in 0.680 ms. An unfinished host response was ineligible and stopped it in 0.204 ms. None fetched a dynamic file.

The [32 disconnected cases](startup-sync.md#verification) and 116 focused regression checks all passed. The linked commands reproduce those offline checks. The three rehearsals and single public visit used a private harness. An offline reconciliation compared the original sample with the stop and the independent request counts. Checksums confirmed the prior observation records remained unchanged.

An isolated delivery test would be needed to show whether the same checks can gate one synthetic response, verify the returned registration before execution and repeat the decision with exact fingerprints in a fresh ZIP guest. This observation grants no delivery permission.
