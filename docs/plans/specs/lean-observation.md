# Complete startup inventory after browser shutdown

[Milestone 6 plan](../unfamiliar-site-authoring.md#delivery-order) · [Issue #299](https://github.com/coryj627/a11yquest/issues/299) · [Observation](../unfamiliar-site-sessions.md#selective-parsing-after-shutdown) · [Earlier cutoff](budget-observation.md) · [Worker comparison](lean-inventory.md)

## Decision

**The optimized parser covered the full startup inventory. Each of six pending script requests matched one exact call position. Only one had a verified browser hold when setup stopped.**

Keep the live one-file limit and the original cutoff. A position match explains which code requested a file. A [native hold](../../../references/evaluation/native-responses.mjs) ties a particular intercepted route to Chromium’s network ID and frame using a unique marker. Five such bindings were unconfirmed. The snapshot cannot tell whether their markers would have arrived later. The earlier [receipt timing study](receipt-timing.md) concerned responses after delivery. These requests were withheld before any host read.

The [subsequent isolated timing comparison](hold-timing.md) observed delayed bindings with every dynamic request blocked and the first cutoff intact. It cannot classify this earlier visit. This observation provides no evidence about the contents of a dynamic response, whether it is needed, or whether the journey or its ZIP could run.

## Scope and acceptance criteria

1. Keep the author’s original wording locally. Check the complete preview and its first action. Use one fresh disconnected browser. Allow the restricted host to supply only the initial document and checked startup assets. Independently deny dynamic lookups, another navigation, interactions and approval.
2. Preserve the first interruption and the evidence available at that point. No extra wait or retry. Record only counts, request ordinals and screened classifications.
3. Require browser shutdown before consuming the frozen snapshot once. Only then let the [host observer](../../../references/evaluation/pending-pair.mjs) select the [optimized worker](lean-inventory.md#what-changes) and the 1.25 MiB budget. Keep the original worker and 1 MiB comparison available. Leave the guest, prediction rules, individual limits, deadlines and replay checks unchanged.
4. Require the original tags, confirmed handoffs, a common snapshot, all registrations and a separate verified loader. Discard partial worker results on failure. Check every alternative under the [position rules](position-choice.md#acceptance-criteria) independently of route binding. Never send the results back to the browser.

## First public attempt

The fresh guest stopped during setup with overlapping pending scripts after 1,382 ms of browser work. The 39 confirmed responses covered one document, three stylesheets and 35 declared scripts, including the checked preload. All six pending native script requests had distinct addresses and shared the same snapshot. None matched a declaration or preload. The host read and delivered zero dynamic files.

| Measurement | Result |
| --- | --- |
| Original inventory | 35 eligible tags, 35 handoffs and 35 receipts. The small-file comparison recognized 27 registrations. |
| Worker starts | Zero before shutdown, seven after the stop was saved and the browser closed |
| Larger inputs | 7 of 7 parsed in 586 ms of worker time, 1,124,818 bytes combined, largest 228,714 bytes |
| Complete inventory | 34 registrations and one independently verified loader, with no ownership conflict |
| Candidate set | 16 calls, 12 candidates for seven possible addresses. The set met the group limits. |
| Verified holds | One of six at the cutoff, separate from 39 confirmed startup responses |

### Individual requests

Ordinals refer only to this visit. The live predictor matched request 1. The other five shared their caller file with the mapping table and failed the live source-count requirement. The loader was separate. The following comparisons use the full inventory after shutdown.

| Request | Native hold at cutoff | First candidate | Second candidate |
| ---: | --- | --- | --- |
| 1 | Verified | Exact match | No second candidate |
| 2 | Unconfirmed | Caller mismatch | Exact match |
| 3 | Unconfirmed | Caller mismatch | Exact match |
| 4 | Unconfirmed | Caller mismatch | Exact match |
| 5 | Unconfirmed | Caller mismatch | Exact match |
| 6 | Unconfirmed | Caller mismatch | Exact match |

Each pair used the same requester, mapping key and child module ID. Only one of the two distinct caller positions matched in each case. Candidate order carries no authority. The seventh possible address had no pending request.

[The previous observation](budget-observation.md#first-attempt) stopped on the first larger input with a worker memory failure and captured just one pending request. The aggregate sizes match across visits. Neither byte identity nor parse order across visits was established. The [controlled comparison](lean-inventory.md#worker-comparison) measured the two workers on identical synthetic inputs.

## Offline verification

Two fresh disconnected rehearsals used simulated DNS and HTTPS. At exactly 1,310,720 bytes all seven workers started after shutdown and a late computed call remained visible. An additional byte stopped the other rehearsal at input seven and discarded the six partial results. Neither rehearsal read any dynamic file.

The [observer tests](../../../references/evaluation/pending-six.test.mjs) require shutdown, single consumption, no dynamic reads and unchanged missing holds. A duplicate owner beyond 64 KiB invalidates the inventory even when all six positions match. During fixture development a duplicate active requester replaced the initiating function and prevented the intended observation. The test duplicates an inactive owner so that both ownership and call positions can be checked.

Reproduce the simulated checks with Node 24, Chromium and the project Playwright installation.

```sh
A11YQUEST_VERIFY_INSTALL=1 node --test references/evaluation/{bounded-inventory,lean-inventory,module-mappings,pending-origin,pending-pair,pending-six}.test.mjs
```
