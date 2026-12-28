# Queuing predicted scripts before the first browser hold

[Milestone 6 plan](../unfamiliar-site-authoring.md#delivery-order) · [Issue #323](https://github.com/coryj627/a11yquest/issues/323) · [Previous stop](guest-worker-live.md) · [Guest worker](guest-worker.md) · [Overlapping scripts](sync-group.md)

## Decision

**The isolated guest verified groups of one through six scripts arriving before the first browser hold.** Fresh ZIP replays confirmed the header click and the destination with the requests reversed. The [earlier stop](guest-worker-live.md#first-public-attempt) remains the only evidence for that public attempt. The second public request's exact call is still unknown.

This experiment uses synthetic documents, simulated DNS and HTTPS, and [disconnected Chromium](isolated-browser.md). It changes no production permissions. There were no public visits or model calls.

## Scope and acceptance criteria

1. At the first dynamic request, require all 35 startup receipts in the fixture, the complete inventory, one separate loader and a single exact match. Keep the original evidence and start the 250 ms clock before evaluating it. When any startup receipt is outstanding, retain the earlier single-request wait and refuse additional traffic.
2. Count the original request toward the limit of six. Accept only distinct predicted script requests from that inventory on the same document, frame and loader. Close the queue on the first native hold of **any** member. A new request while that group is awaiting verification must stop the guest.
3. Withhold all dynamic lookups until every queued request has an independent browser hold, caller, address, mapping, exact call and applicable replay checks. Require worker shutdown and recheck the entire group's identity and selections before the deadline. No member gets a new clock.
4. Verify each response, module registration, fingerprint and native receipt. Require a verified click and a visible destination heading at the expected address. Repeat the checks after independent offline installation of the approved ZIP with a fresh browser, worker and ledger.

[Chromium's native request IDs](../../../references/evaluation/native-responses.mjs) identify which response the browser is holding. Chromium cannot tell whether every pending request matches the host's original predictions and reviewed ZIP. The [group check](../../../references/evaluation/sync-group.mjs) records the original identities, then compares each against the same inventory before releasing the wait. The [timer](../../../references/evaluation/startup-sync.mjs) includes that comparison. An interruption wakes waiting routes only to stop them. After successful verification, the [existing overlap rule](sync-group.md#scope-and-acceptance-criteria) still checks any new sibling independently until the first dynamic handoff. Neither window can increase the combined limit of six.

## Results

The two-file reproduction before the change stopped at 4.992 ms with 35 startup receipts, two requests and zero dynamic holds or lookups. After the change the first pair passed at 18.000 ms and the reverse replay at 16.257 ms. The first one-through-six series also passed. The table reports a separate series with the final per-member recheck inside the deadline.

| Files | Startup decision, exploration / ZIP (ms) | Browser time, exploration / ZIP (ms) | Receipts per guest |
| --- | ---: | ---: | ---: |
| 1 | 12.490 / 12.331 | 794 / 600 | 41 |
| 2 | 26.068 / 19.327 | 801 / 635 | 42 |
| 3 | 17.918 / 27.236 | 717 / 593 | 43 |
| 4 | 35.966 / 32.855 | 776 / 663 | 44 |
| 5 | 43.191 / 34.656 | 785 / 620 | 45 |
| 6 | 29.966 / 42.775 | 786 / 640 | 46 |

Each guest parsed seven large inputs totaling 1,124,818 bytes using one worker. The original inventory contained 34 registration scripts and one loader, 16 calls, 12 candidates and seven possible addresses. Five addresses had two possible calls each. The browser held every queued response before the first lookup. Only execution of every required module made the header link available.

The simulated server reversed replies in exploration. The replay requested files in reverse and received replies in read order. An additional six-file replay reversed the browser's actual hold notifications. A separate six-file pair used immediate replies without a server gate or modified browser notifications. Those startup decisions took 34.128 / 52.026 ms in exploration and replay respectively.

## Refusals and timing

| Control | Observed outcome |
| --- | --- |
| Queue disabled, or three startup receipts missing | The second request stopped the guest before lookup. |
| Third request observed after the second script's hold but before the first script's hold | The first observed hold closed admission. No dynamic lookup. |
| Changed frame or loader, unrelated traffic, absent caller or mismatched native ID | No dynamic lookup or approval. |
| First or sibling hold missing, delayed worker shutdown | No dynamic lookup. All six requests remained unbound. |
| Seventh request, unreviewed third address, changed call position or unresolved call | The entire group stopped before lookup. |
| Missing member, missing browser receipt or request after handoff | Replay could not confirm the action. |
| Wrong module registration, each of six changed files, changed media type or disposition | The affected file did not reach the browser. |
| Changed startup file | No dynamic lookup. |
| Diverted click or hidden result | No successful replay. The unexpected destination was never delivered. |

The clock tests added five requests at 240 ms. The guest could still verify at 249 ms and refused at 250 and 251 ms. Timer notifications may arrive after the deadline. The final clock check prevents late success.

Two assertions failed in the first negative series. A changed startup fingerprint stopped the guest before any worker started, and a missing first hold cancelled the wait at 249.815 ms. Both withheld every dynamic lookup. The updated observer checks actual starts and exits. It permits zero starts only on an early response mismatch with no parsed inputs or dynamic lookup. A missing hold must reach either the group deadline or the browser's independent hold timeout. These changes affect the assertions only.

## Verification

Use the [local prerequisites](isolated-browser.md#reproduce), a cached Playwright image, a populated offline package cache and the pinned seccomp profile. The [browser comparisons](../../../references/evaluation/sync-group.trial.mjs) use fresh guests for each exploration and each ZIP extraction. [Clock controls](../../../references/evaluation/sync-delivery.trial.mjs) advance time during the final identity check.

```sh
export A11YQUEST_TEST_SECCOMP="$profile" A11YQUEST_VERIFY_INSTALL=1
node --test --test-name-pattern='early group' references/evaluation/sync-group.trial.mjs
node --test references/evaluation/sync-delivery.trial.mjs
```

All 19 queue tests passed in 50 fresh guests. There were 10 completed explorations, 9 interrupted explorations, 10 successful ZIP replays and 21 refused replays. The other 228 checks passed across the earlier group and worker cases, clock controls, single-file delivery, startup synchronization, parser inventory, request identity and selective discovery.

The [three-page comparison](queue-journey.md) subsequently exercised the same queue across two scoped navigations, a heading choice and a native dialog. Later documents had no script permission.
