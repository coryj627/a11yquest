# Public header trial with up to six overlapping scripts

[Milestone 6 plan](../unfamiliar-site-authoring.md#delivery-order) · [Issue #317](https://github.com/coryj627/a11yquest/issues/317) · [Session record](../unfamiliar-site-sessions.md#startup-expired-before-the-header-click) · [Previous public attempt](sync-live.md) · [Isolated group verification](sync-group.md)

## Decision

**Startup verification expired before the guest clicked the header link.** Chromium requested one dynamic script while three startup scripts still needed confirmation. Two more receipts had arrived when the guest stopped at the 250 ms limit. The guest withheld the dynamic file without starting its address lookup. The trial never reached the six-file limit.

The [previous public attempt](sync-live.md#first-public-attempt) had all 35 startup receipts at the first dynamic request. A second request then arrived during address lookup. This attempt stopped earlier. It provides no evidence that the earlier overlap would now succeed on the public application.

## Scope and acceptance criteria

1. Retain the five original instructions privately. Check that the single-action preview matches the first instruction in the full preview. Grant one visit for that action only. Require a click on the requested header link, its same-origin destination and a matching visible heading.
2. Use a fresh [disconnected guest](isolated-browser.md) with a restricted host. Keep the checked preload and exact script tag, first-party scope, request and response checks, execution restrictions, resource limits and independent browser evidence. Stop at the first failed check.
3. Preserve the original request sample. Finish only previously admitted startup work within [250 ms](startup-sync.md). Reject additional traffic during the wait. After verification allow up to five more requests alongside the first, all observed before the first dynamic handoff. Require each file's exact call, mapping, native binding, registration, response and receipt independently.
4. Only a complete exploration can produce a reviewed journey and authorize one independently extracted ZIP replay. Require offline installation, a fresh isolated browser, exact membership and fingerprints, and fresh interaction and destination checks. No retries, later actions or AI transfers.

The six-file authorization applied only to this trial and its conditional replay. The checked-in [experiment](../../../references/evaluation/sync-group.mjs) still requires simulated transport. Production behavior is unchanged.

## First public attempt

Both previews agreed. The host read the initial document, three stylesheets and 35 startup scripts. The preload matched its tag. All 35 script buffers had entered verification before the first dynamic request. The guest preserved the original sample, which had 31 registration scripts and a separate loader. It recorded 16 calls, 12 candidates and seven potential addresses. One candidate matched the requested address. By the time the guest stopped, it had the dynamic request's native hold and caller evidence. The full inventory was still required.

| Observation | Startup receipts | All browser receipts | Native holds | Dynamic lookups / reads / handoffs |
| --- | ---: | ---: | ---: | ---: |
| First dynamic request | 32/35 | 36 | 39 | 0 / 0 / 0 |
| Deadline stop | 34/35 | 38 | 40 | 0 / 0 / 0 |

The extra hold belonged to the dynamic request. The host had made 39 reads at both observations. At the stop it had handed 38 responses to Chromium, which confirmed all 38. The last startup script had yet to reach the browser.

The first sample took 0.190 ms. The timer recorded expiry at 250.216 ms. A callback after the deadline can only refuse. The [serial parser](../../../references/evaluation/bounded-inventory.mjs) admitted seven large files totaling 1,124,818 bytes and recorded six complete parses. It reported cancellation at input seven. This record cannot distinguish a queued worker from one already running at cancellation. It does not establish a parser error or a missing browser receipt for a delivered file. The recorded 849 ms of worker time overlaps 1,813 ms of browser work.

**Zero confirmed actions.** The guest closed before arming navigation. No approval, save, public ZIP, replay, second visit or model call followed. The destination, keyboard and screen reader behavior remain unverified.

## Offline comparison

All 18 [group tests](sync-group.md#verification) passed on the merged build. Nine further rehearsals used the private trial harness with simulated DNS and HTTPS. One file, six files with startup complete and six with one outstanding worker each completed exploration and a fresh ZIP replay. A separate changed-file replay refused that response before delivery. New traffic during startup, expiry, wrong registration, a seventh request and a request after handoff each prevented approval.

After the public stop, nine new disconnected guests used generated inputs. The comparison held the input sizes, 35 script tags, three stylesheets, 16 calls and 12 candidates constant. It scheduled three outstanding startup receipts at the first dynamic request. Each row covers three fresh explorations. No public response bodies or timings were fed to the guest.

| Synthetic workload | Startup decisions (ms) | Result |
| --- | --- | --- |
| Two padded modules and the existing dense final input | 224.258, 217.399, 216.190 | All three guests verified six files and confirmed the click and destination. |
| Replace padding with 2,200 and 2,900 registrations, preserving file lengths | 251.394, 251.264, 252.324 | All three expired with 34 startup receipts and zero dynamic reads. |
| Padded case with 160 ms extra fixture delay | 251.901, 251.079, 251.373 | All three expired with 33 startup receipts and zero dynamic reads. |

For this comparison, use the [group fixture](../../../references/evaluation/sync-group.trial.mjs) with six dynamic files and three stylesheets. Mark the fifth, sixth and seventh large inputs asynchronous. In the [overlap helper](../../../references/evaluation/startup-overlap.mjs), let four workers start before coordinating the fifth with the native hold. Use distinct module IDs in the two denser inputs. Only the test fixture controls timing. The guest keeps its original deadline. These observations illustrate variability on one host. They are not performance thresholds.

A separate profiling check assumed every admitted input would start a worker. The third guest expired after six starts and exposed that incorrect assumption. Three further profiles counted actual starts separately from admissions. The final worker started 146.9–170.3 ms after the request. In two runs it returned a result after 236.2 and 243.2 ms, yet the guest still lacked a required receipt at expiry. In the third it never returned a result before cancellation. All six profiling visits stopped without a dynamic read. These timings are separate from the nine comparisons and the public visit.

## Next decision

Evaluate whether a single bounded parser worker per fresh guest can reduce repeated setup work while processing startup files serially. Keep each file's inventory independent, cancel and discard the worker on failure, retain all current limits and repeat the fresh ZIP and changed-input controls. The synthetic results show that workload can affect this deadline. They do not establish how much time worker reuse would save or whether it would resolve the public stop. Any new public attempt needs a separate decision.
