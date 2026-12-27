# Verifying one dynamic script after a bounded startup wait

[Milestone 6 plan](../unfamiliar-site-authoring.md#delivery-order) · [Issue #311](https://github.com/coryj627/a11yquest/issues/311) · [Read-only observation](sync-observation.md) · [Startup comparison](startup-sync.md)

## Decision

**One synthetic dependency worked in exploration and in two fresh ZIP replays.** All three browsers independently verified the same call, checked the returned registration before delivery, and reached the requested page by clicking the header link. All 18 refusal cases stopped. The one-file live limit stays in place. No public visit, model call or production change occurred.

This answers a timing question for a generated application. Verifying a registration establishes which module the response supplies. It cannot establish whether arbitrary code is safe or whether a live application will load a second dependency. The earlier public observation withheld every dynamic script. A [separately authorized public trial](sync-live.md) later stopped on a second request before either dynamic file was fetched.

## Scope and acceptance criteria

1. Use the [disconnected launcher](isolated-browser.md#reproduce), simulated DNS and HTTPS, a fresh guest for every visit and a separate approval for each execution. Keep the worker, host and browser limits. Preserve the incomplete sample taken when Chromium requests the script.
2. Freeze startup admission. Before 250 ms elapse from that request, finish only work already admitted. Require every startup receipt, unique module ownership, the separate loader and the original native hold. Refuse additional traffic, a changed document, lost binding or expiry. Match the original one-file prediction to the complete inventory at the browser's exact call position before looking up the child.
3. Require a single registration for the predicted module ID. Check the existing response rules and, on replay, exact fingerprints before any handoff. A successful run must show the link created by the registered module, click it in the header and verify both the URL and visible heading.
4. Save the reviewed plan and export it. Verify the same ZIP digest, extract into an empty directory, install offline and repeat the checks from scratch on every replay. Refuse changed bytes, response fields and outcomes. A failed run must leave the original ZIP usable.

The [experimental guest](../../../references/evaluation/sync-delivery.mjs) embeds the [same observer](../../../references/evaluation/load-observation.mjs) and [bounded wait](../../../references/evaluation/startup-sync.mjs) in disposable copies before review. Chromium supplies the request identity, stack, response and script parsing events. The host compares these with its original prediction and the verified buffers that had entered the parser queue. Chromium cannot identify those host buffers. The observation-only path still stops on a match.

The existing [first-visit checks](../../../references/evaluation/first-visit.mjs) parse the returned registration in the host. The replay ledger binds document responses, script addresses and bytes, literal media and disposition fields and the selected mapping. The trial records the order of DNS lookup, host read, registration check at handoff, Chromium receipt and parsing. Only execution of the fixture's module creates the link. A receipt alone cannot establish the requested outcome.

## Results

The [fixture](../../../references/evaluation/startup-overlap.mjs) delayed completion of the final worker until the browser held the dynamic request. The seven large inputs totaled 1,124,818 bytes. The complete inventory contained 34 registration scripts and one loader, 16 calls, 12 candidates and seven possible addresses. One call matched. The first sample remained incomplete in every successful run.

| Fresh guest | Startup receipts at request → decision | Time to decision | Browser work | Confirmed responses |
| --- | --- | ---: | ---: | ---: |
| Exploration | 34/35 → 35/35 | 98.872 ms | 1,317 ms | 38/38 |
| First ZIP replay | 34/35 → 35/35 | 99.756 ms | 1,000 ms | 38/38 |
| Same ZIP after refusals | 34/35 → 35/35 | 93.216 ms | 927 ms | 38/38 |

Each successful guest received two documents, 35 startup scripts and one dynamic script. The link was absent from the initial markup. Each guest completed one header click to the article and verified its heading. This trial measures browser clicks. Keyboard and screen reader access remain unmeasured.

| Refusal controls | Count | Observed stopping point |
| --- | ---: | --- |
| Substituted prediction, conflicting startup ownership, unfinished host response, additional request during the wait, expired wait | 5 | No dynamic lookup or read. |
| Unexpected module ID or extra registration in exploration | 2 | One read each. Neither reached Chromium. |
| Verified module requested another file | 1 | First file executed. No second read or approved plan. |
| ZIP with changed initial markup, caller or outstanding startup bytes | 3 | Each changed response stopped before delivery. No dynamic read. |
| ZIP with changed module ID | 1 | Registration refused before delivery. |
| ZIP with one extra byte, changed media case or changed disposition case | 3 | Registration passed. Fingerprint failed before delivery. |
| ZIP with matching files but expired wait | 1 | No dynamic read. |
| ZIP with redirected click or hidden destination heading | 2 | Unexpected navigation blocked. Hidden heading left the outcome unconfirmed. |

The 21 guests comprised nine explorations and 12 independent extractions of the same ZIP. The series used 22,309 ms of browser work in 38.2 seconds elapsed. Decision times include the initial sample, remaining worker time and browser confirmation. They overlap browser work. Timer callbacks for the two expiry controls ran just after 250 ms and could only refuse.

The first exploration and replay passed. In the first expanded series the unfinished-response fixture waited for a worker that could never start. It timed out without a dynamic read. Removing that fixture dependency let the guest observe the unfinished response and reject it immediately. Three targeted checks and a separate 20-guest series then passed.

Review found a race between the deadline check and recording the result. Advancing the clock during the final identity check reproduced incorrect acceptance at 250 and 251 ms. The decision and report now use the same final time sample. Three deterministic tests accept 249 ms and refuse 250 and 251 ms. The fresh series above adds a prediction mismatch and checks lookup order in exploration and replay. Its measurements exclude all earlier runs.

## Verification

All 12 [trial tests](../../../references/evaluation/sync-delivery.trial.mjs), the [32 synchronized comparisons and 116 focused checks](startup-sync.md#verification) passed. Use Node 24, the installed Playwright dependencies and the [local container prerequisites](isolated-browser.md#reproduce). Run the linked regressions separately from the new series.

```sh
A11YQUEST_TEST_SECCOMP="$profile" A11YQUEST_VERIFY_INSTALL=1 \
  node --test references/evaluation/sync-delivery.trial.mjs
```
