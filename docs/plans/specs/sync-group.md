# Verifying up to six overlapping scripts after startup

[Milestone 6 plan](../unfamiliar-site-authoring.md#delivery-order) · [Issue #315](https://github.com/coryj627/a11yquest/issues/315) · [Earlier public stop](sync-live.md) · [Single-file comparison](sync-delivery.md) · [Concurrent requests](six-dependencies.md)

## Decision

**One through six overlapping scripts worked in isolation.** In each case the guest verified the requested header link, clicked it and confirmed the destination URL and visible heading. Fresh ZIP replays repeated those checks with requests in reverse order. The single-file control still refused the second request during address lookup.

The live limit remains one file. The change applies only to disconnected test guests using synthetic content. No public visit, provider call or production change occurred. A separate decision is needed before allowing multiple live dependencies. The earlier public stop remains the result for that visit.

## Scope and acceptance criteria

1. Preserve the first request sample. At most 250 ms from that observation, require the full startup inventory, unchanged predictions, the same page, exact browser call and native hold. Finish only work already admitted. Any other request during this interval ends the visit.
2. After verification, count the first request and up to five others from that same startup inventory. Close admission at the first dynamic handoff. A hold for an already observed request can finish later within its own existing deadline. A later request cannot join.
3. Independently verify each original request, caller, position, mapping, loader, address, hold, returned module registration, response and browser receipt. No script can supply evidence for another. Require the complete set before confirming the interaction.
4. Require a new guest for each exploration and extraction. Check the saved ZIP digest and install offline in an empty directory. Require exact membership and fingerprints on every replay, with fresh evidence for the action and result.

The [experimental guest](../../../references/evaluation/sync-group.mjs) joins the existing [startup wait](../../../references/evaluation/startup-sync.mjs) and [first-visit checks](../../../references/evaluation/first-visit.mjs) in disposable copies. Chromium reports the request and response identities. It cannot determine which host-side parser inputs were already admitted or which calls the earlier inventory predicted. The guest compares the original and final predictions using the same parser outputs, without a second worker pass. It still requires a separately verified loader and a preload matched to its original script tag.

The guest records membership at the browser request event. It rechecks identity at binding, before address lookup, before connection and at delivery. The ZIP pins the page responses, script addresses, literal media and disposition fields, bytes and selected mappings. Where two call positions map to the same address, a separate fingerprint checks the executing position before reading the file. The replay harness supplies simulated transport, scheduling and a [bound disconnected browser](isolated-browser.md). It leaves the exported runner and ledger intact.

## Results

The [fixture](../../../references/evaluation/startup-overlap.mjs) delayed completion of the last worker until Chromium held the first dynamic request. The first sample retained 34 of 35 startup receipts. All 35 were present at verification. Seven large inputs totaled 1,124,818 bytes. The complete inventory contained 34 registration scripts and one loader, 16 calls, 12 candidates and seven possible addresses. Five addresses each had two possible call positions.

The synthetic page scheduled the remaining requests after 350 ms. The simulated server kept the first lookup pending until the last request appeared. This reproduced overlap after the startup decision. Only the fixture knew the count or delay. The server reversed the replies in exploration. In replay the browser reversed the requests and the server replied in read order. Only execution of every required module created the header link.

| Files | Startup decision, exploration / ZIP (ms) | Browser time, exploration / ZIP (ms) | Browser receipts, exploration / ZIP |
| --- | ---: | ---: | ---: |
| 1 | 89.365 / 88.055 | 1136 / 936 | 38 / 38 |
| 2 | 90.220 / 92.501 | 1346 / 1249 | 39 / 39 |
| 3 | 89.169 / 90.885 | 1360 / 1200 | 40 / 40 |
| 4 | 92.465 / 96.803 | 1344 / 1241 | 41 / 41 |
| 5 | 88.915 / 88.298 | 1388 / 1199 | 42 / 42 |
| 6 | 87.577 / 86.727 | 1395 / 1248 | 43 / 43 |
| 6, startup complete | 7.378 / 16.440 | 1455 / 1326 | 46 / 46 |

Each time to decision includes the initial sample and falls within browser time. The first six rows include two documents, 35 startup scripts and the indicated dynamic files. In the final row all 35 startup receipts were already present at the first request, as in the earlier public observation. That fixture added three stylesheets, returned replies immediately and verified that one hold completed after another file's handoff. Each successful six-file run resolved the five pairs independently.

| Refusal controls | Count | Observed result |
| --- | ---: | --- |
| Exploration with additional traffic during startup, expired wait or newly predicted call | 3 | No dynamic read. The last input raised the choice count from 11 to 12, still inside the size limit. |
| Single-file control during lookup | 1 | Second request stopped the visit before either dynamic read. |
| Missing native hold or wrong registration on the second file | 2 | No read without a hold. The file claiming the first module's ID was read and withheld. |
| ZIP with a missing receipt | 1 | Chromium parsed all six files. Five receipts could not confirm setup. No navigation. |
| ZIP with an extra address below the cap, a seventh request, a request after first handoff or a missing file | 4 | The unexpected requests stopped before their reads. Five valid files could not complete a six-file plan. |
| ZIP with a different literal position or computed argument for the same file | 2 | No read of the affected address. |
| ZIP with one byte added to each dynamic file in turn, or changed media or disposition case | 8 | All six reads reached the simulated server in each case. Every changed response failed before its own handoff. |
| ZIP with a changed startup input or expired wait | 2 | No dynamic read. |
| ZIP with a redirected click or hidden heading | 2 | Unexpected destination blocked. The hidden heading left the result unconfirmed. |

All 25 controls left zero confirmed actions. Two unchanged ZIPs succeeded again after their refusal tests.

**Delivery is per file.** When a later response failed its fingerprint, as many as five independently verified scripts had already been handed to Chromium. The changed file stayed withheld and the guest stopped. Earlier execution cannot be undone. Registration and provenance checks do not establish whether arbitrary code is harmless. The experiment measures a browser click. Keyboard and screen reader access, other request schedules and the live application remain unverified.

## Verification

All 16 [trial tests](../../../references/evaluation/sync-group.trial.mjs) passed. In the combined series 16 explorations and 28 independent extractions used 44 fresh guests. Ten explorations and nine ZIP runs confirmed the action. The series used 54,782 ms of browser work in 89.8 seconds elapsed.

The two-file pilot, first full range and initial refusal series passed. Two extra checks needed fixture corrections. The first already-complete fixture supplied plain stylesheet headers and stopped on response policy before any dynamic request. Supplying the same inline stylesheet fields as the earlier comparison allowed that case to run. The first changed-inventory control correctly stopped before lookup, but its test also expected a registration failure. The corrected test isolates a new prediction within the existing size bounds and expects no registration attempt. Both targeted checks passed before the combined series. Earlier runs are excluded from the table.

Use Node 24, the installed Playwright packages and the [local container prerequisites](isolated-browser.md#reproduce). Run the [one-file and timing regressions](sync-delivery.md#verification) separately.

```sh
A11YQUEST_TEST_SECCOMP="$profile" A11YQUEST_VERIFY_INSTALL=1 \
  node --test references/evaluation/sync-group.trial.mjs
A11YQUEST_TEST_SECCOMP="$profile" A11YQUEST_VERIFY_INSTALL=1 \
  node --test --test-name-pattern='selective scopes|one-file control' references/evaluation/six-dependencies.test.mjs
```
