# Passive request binding checks during normal shutdown

[Milestone 6 plan](../unfamiliar-site-authoring.md#delivery-order) · [Issue #303](https://github.com/coryj627/a11yquest/issues/303) · [Session record](../unfamiliar-site-sessions.md#passive-monitoring-during-shutdown) · [Isolated timing comparison](hold-timing.md) · [Earlier public observation](lean-observation.md)

## Decision

**Two requests had verified bindings at the original stop. The other four verified during normal shutdown, all within 1.697 ms of that stop.** This visit provides no reason to delay closure. Keep the one-file live limit. The first interruption still stands.

A binding connects an intercepted route to a specific Chromium request and frame. The later evidence explains the timing of this visit only. It cannot reclassify the five unconfirmed bindings from #299, authorize a read or establish the contents of a withheld file.

## Scope and acceptance criteria

1. Preserve the original instructions locally and check the first action against the complete preview. Use one fresh [disconnected browser](isolated-browser.md) and restrict the host to the initial document and eligible startup assets. Independently deny dynamic script lookups, subsequent navigation, interaction and approval.
2. Retain the first interruption. Record the initial holds by native request order and compare them with the independently frozen [pending request snapshot](../../../references/evaluation/pending-pair.mjs). Never substitute a late binding for a missing initial hold.
3. Use the passive arm of the [timing comparison](../../../references/evaluation/hold-timing.trial.mjs). The [native observer](../../../references/evaluation/native-responses.mjs) cancels pending resolvers before the [diagnostic](../../../references/evaluation/hold-timing.mjs) checks subsequent markers. Keep the original request deadlines and 10 ms diagnostic ceiling. Start shutdown immediately. Neither browser nor context closure waits for a marker.
4. Save the stop separately. After shutdown compare the positions in the original snapshot once using the [selective parser](lean-inventory.md) and existing 1.25 MiB aggregate budget. Keep private evidence local and publish only screened counts, timings and classifications.

## First and only public visit

The guest stopped during initial setup after 1,416 ms of browser work. It had mapped the first dynamic request and withheld it. The one-file rule refused an additional script. The host confirmed all 39 startup responses covering one document, three stylesheets and 35 declared scripts, including the verified preload. The initial 41 native pauses comprised those 39 responses and two held dynamic requests.

All six pending routes had distinct addresses and shared the same startup snapshot. The timing observer agreed with the frozen snapshot on each initial hold. Times below measure when the host verified the marker relative to the stop. They cannot separate Chromium scheduling from transport or host processing time.

| Request in this visit | Binding at cutoff | First verified during shutdown | Exact call matches after shutdown |
| ---: | --- | ---: | ---: |
| 1 | Verified | — | 1 of 1 |
| 2 | Verified | — | 1 of 2 |
| 3 | Unconfirmed | 1.344 ms | 1 of 2 |
| 4 | Unconfirmed | 1.678 ms | 1 of 2 |
| 5 | Unconfirmed | 1.693 ms | 1 of 2 |
| 6 | Unconfirmed | 1.697 ms | 1 of 2 |

The complete inventory took 587 ms of worker time after shutdown. All seven larger inputs parsed, totaling 1,124,818 bytes. The 27 smaller registrations, seven larger registrations and separate loader accounted for all 35 scripts. The observer compared 12 candidates for seven possible addresses across 16 calls. In each of five pairs the caller shared the table file and only one call position matched.

Only request 1 matched the live predictor. The complete inventory and later bindings were available too late to govern delivery. **Zero dynamic files were read or delivered.** There was no click, destination check, approval, ZIP, model transfer or retry. A future test would need to establish the applicable evidence before each read, independently in every guest.

## Offline checks

Two disconnected rehearsals used simulated DNS and HTTPS. Each recorded two holds at the stop and zero dynamic reads. In the first, four more bindings verified during normal shutdown. In the second, the test harness deliberately withheld one marker from the observer. Three more verified and the omitted request remained unconfirmed at closure. The parser accepted exactly 1,310,720 bytes in the first rehearsal and discarded the partial inventory at one byte over the limit in the second.

All 108 focused checks passed. The command below reproduces those 108 checks with Node 24, Chromium and the existing Playwright installation. The two disconnected rehearsals and the public observation used a separate private harness.

```sh
A11YQUEST_VERIFY_INSTALL=1 node --test references/evaluation/{native-responses,pending-pair,pending-six,lean-inventory,bounded-inventory}.test.mjs
```
