# Public header trial with one parser worker per guest

[Milestone 6 plan](../unfamiliar-site-authoring.md#delivery-order) · [Issue #321](https://github.com/coryj627/a11yquest/issues/321) · [Session record](../unfamiliar-site-sessions.md#second-request-before-the-first-observed-dynamic-hold) · [Isolated worker comparison](guest-worker.md) · [Previous public attempt](sync-group-live.md)

## Decision

**A second dynamic script request interrupted verification before the first observed dynamic hold.** All 35 startup scripts were confirmed. The guest had no permission to fetch either dynamic file at that point. It stopped after 30.844 ms of the 250 ms window, with zero dynamic lookups, reads or deliveries. The header click and destination remain unverified.

The [earlier attempt](sync-group-live.md) expired with 34 startup receipts. This time all 35 were already present when the first dynamic request arrived. The different timing prevents attributing that difference to worker reuse alone.

## Scope and acceptance criteria

1. Compare the private five-instruction preview with the single-action preview. Authorize one fresh guest to follow only the first header link. Require a browser click, the observed same-origin destination and a matching visible heading. Stop on the first refusal.
2. Keep [Chromium disconnected](isolated-browser.md), with the existing host request and response checks, matched preload, execution safeguards and resource limits. Reuse a single [bounded parser worker](guest-worker.md#implementation) within that guest. Require separate evidence for every file.
3. Preserve the initial request, original predictions, all startup receipts and the first dynamic request’s native hold. Complete verification and worker shutdown within 250 ms. Refuse additional traffic during this check. After verification allow [up to six overlapping dynamic files](sync-group.md#scope-and-acceptance-criteria), each requiring its own verified source, exact call, response, registration and browser confirmation.
4. Only after successful exploration and review, allow one fresh ZIP extraction and replay with offline installation, exact file membership and fingerprints, a new worker and independent interaction checks. No retries, later actions or model transfers.

The public trial used a disposable copy bound to the approved origin and action. The checked-in evaluation still requires simulated transport. Production behavior is unchanged.

## First public attempt

Both previews agreed. The host read one document, three stylesheets and 35 declared scripts. Chromium confirmed all 39 responses, including the preload associated with its script tag. One worker parsed seven large inputs totaling 1,124,818 bytes. The guest recorded 413 ms of parser work within 1,464 ms of browser time.

| Evidence | At the first dynamic request | At the stop |
| --- | ---: | ---: |
| Startup receipts | 35/35 | 35/35 |
| Completed large inputs | 7/7 | 7/7 |
| Browser holds and receipts across all resources | 39 and 39 | 39 and 39 |
| Dynamic requests observed | 1 | 2 |
| Dynamic holds observed | 0 | 0 |
| Dynamic address lookups, reads and handoffs | 0, 0, 0 | 0, 0, 0 |

The first sample took 27.844 ms. It contained 34 registration scripts and one separate loader, 16 calls, 12 candidates and seven possible addresses. The first address matched one exact call. The second request was another same-origin script GET. Its address had two possible matches in the original predictions. Neither request had a query. The guest stopped before resolving the second call position. Its presence in the predictions could not authorize a read.

The [group observer](../../../references/evaluation/sync-group.mjs) accepts additional files only after the first request has passed the [startup check](../../../references/evaluation/startup-sync.mjs). A [native hold](../../../references/evaluation/native-responses.mjs) binds a particular browser request to its intercepted response before the host can look up the address. The second request triggered the new-request stop while the first was still waiting for that evidence. The observer saw two requests. Only the first entered the group and neither was bound. The six-file ceiling was never reached.

**The cancellation label records cleanup.** All seven parses had completed before the first request. The worker was still open when the guest stopped. Cancellation recorded the last input ordinal and the one worker exited during shutdown. No parser error or deadline expiry was observed.

**Zero confirmed actions.** The browser closed before navigation was armed. No approval, saved journey, public ZIP, replay or second visit followed. This trial provides no keyboard or screen reader result.

## Offline checks

Before the visit all 14 [worker comparison tests](guest-worker.md#verification) passed on the merged build. A local preview invocation without the required offline-install flag stopped before launching a browser. With the flag set, both previews matched. Nine private harness rehearsals used simulated DNS and HTTPS. One file, six with startup complete and six with three outstanding receipts each completed exploration and an independently installed ZIP replay. A changed-file replay withheld the substituted file. Additional traffic during startup, delayed worker shutdown, a wrong registration, a seventh request and a late request each prevented approval.

After the visit, a separate comparison used the [group fixture](../../../references/evaluation/sync-group.trial.mjs) with two dynamic requests. All 35 startup receipts were present at the first request. Each row used three new disconnected guests. The fixture issued both requests in the same task or scheduled the second 350 ms later. In the spaced condition the simulated server held the first lookup for the second request, keeping both requests ahead of the first handoff. The guest received no additional time.

| Worker lifetime | Second request | Startup decisions (ms) | Result |
| --- | --- | --- | --- |
| Per guest | Same task | 5.655, 3.227, 3.473 | 3 stops with no dynamic hold or lookup observed |
| Per file | Same task | 3.813, 3.283, 3.262 | 3 stops with no dynamic hold or lookup observed |
| Per guest | Spaced | 12.084, 8.890, 10.737 | 3 verified clicks and arrivals |
| Per file | Spaced | 14.799, 10.572, 9.048 | 3 verified clicks and arrivals |

The first diagnostic series recorded the same browser outcomes. Six per-guest assertions failed because the fixture collected independent thread counts only for the three-pending case. The table reports a separate run after attaching the worker observer to the settled case, without applying its response queue. All 12 checks passed. The fixture’s immediate-reply option could defer reporting the second pause until the first handoff. The public harness did not apply that option. The per-file controls used seven workers. The per-guest controls used one. Every successful case recorded all worker exits before dynamic lookup.

**Independent timing check.** A third series removed the fixture’s pause notification override and the assertion about which hold should arrive last. All 12 outcomes repeated. In the same-task cases the observer recorded no dynamic hold or lookup before cancellation. The per-guest stops took 4.941, 2.937 and 3.935 ms. The per-file stops took 3.384, 3.311 and 3.819 ms. With spacing, startup passed in 11.632, 9.671 and 9.383 ms per guest and 10.877, 8.341 and 8.504 ms per file. These timings describe the guard’s decisions. The records cannot establish when Chromium emitted a notification that the guest never observed.

To reproduce offline, use the [local prerequisites](isolated-browser.md#reproduce) and a disposable copy of the group fixture. Use `explore(t, 2, { reuse, early, settled: true, immediate: true })` with both values of each flag. For settled cases, attach the observers from `threePending(t, net)` without installing its returned scheduler. Keep the existing DNS gate. For the independent check, omit the test override of the session’s `emit` method and the `laterHold` ordering assertion. Check both native holds, lookup counts, receipts and the confirmed header action independently. No public content is needed.

## Next decision

Evaluate a bounded queue **in isolation** for predicted requests arriving before the first observed dynamic hold, limited to cases with all startup receipts already present. Keep every file withheld until the original request and each queued request independently satisfy the evidence checks. Preserve the original timer, six-file cap, refusal of unrelated traffic, worker shutdown and fresh ZIP verification. The current results establish the ordering problem only. They do not establish that the second public script would qualify. Any future public trial requires a separate decision.

The [disconnected queue experiment](early-group.md) subsequently tested this ordering with synthetic scripts. It did not repeat this public visit.
