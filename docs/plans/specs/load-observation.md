# Startup inventory at the first dynamic request

[Milestone 6 plan](../unfamiliar-site-authoring.md#delivery-order) · [Issue #305](https://github.com/coryj627/a11yquest/issues/305) · [Session record](../unfamiliar-site-sessions.md#startup-verification-during-page-load) · [Previous observation](hold-observation.md)

## Decision

**The first dynamic request arrived with only 34 of 35 startup scripts confirmed.** The guest could identify a candidate and bind the request to its intercepted route. It could not exclude a competing registration in the outstanding script. Keep withholding dynamic files and retain the one-file live limit. No evidence from another visit or from shutdown can fill that gap.

## Scope and acceptance criteria

- Check the original five instructions locally and compare the first action against its separate preview. Use one fresh [disconnected guest](isolated-browser.md) and the restricted host on the initial page only. Deny all dynamic files before lookup, prohibit subsequent navigation and stop before any interaction or approval.
- Run the [optimized parser](lean-inventory.md) on verified large startup responses before browser handoff. Retain the existing 256 KiB per file, eight files, 1.25 MiB aggregate, worker memory limits, one second per file and three seconds overall. Keep the existing smaller input limits for executing frame evidence.
- Compare each dynamic request synchronously at its Chromium request notification. Require the same document, a verified preload, every eligible tag accounted for by an original handoff and receipt, unambiguous ownership, and one separate loader. Require exactly one matching caller and mapping, checking both positions when roles share a source. Record native holds separately at the original stop.
- Keep the [measurement](../../../references/evaluation/load-observation.mjs) separate from the [one-file decision](../../../references/evaluation/first-visit.mjs). The observer uses existing browser events, registration parsing and position checks. The extra comparison is necessary because the one-file predictor cannot account for the larger registrations and paired positions. It can stop preparation if a dynamic request overlaps a worker. It cannot grant a read. The [independent denial](../../../references/evaluation/pending-pair.mjs) remains in place.

## First and only public visit

The guest stopped during setup after 2,478 ms of browser work. All seven larger inputs, totaling 1,124,818 bytes, finished parsing by the stop in 1,173 ms of worker time. No worker ran after shutdown. Finishing a parse does not establish that its buffer entered the inventory before a given request.

| Evidence | At the first dynamic request or stop |
| --- | --- |
| Startup inventory at request | 35 eligible tags, 34 handoffs and 34 confirmed receipts |
| Partial prediction at request | 33 registrations and one unclassified script, 16 calls, 12 candidates for seven addresses |
| Dynamic request | One observed. The ordinary predictor mapped it. The complete comparison stopped at startup coverage before selecting a position. |
| Browser holds at cutoff | One declared script awaiting handoff and one withheld dynamic request. Both had a native binding. |
| Host and browser totals | 39 host reads, 38 browser handoffs, 38 confirmed receipts and 40 native pauses |

The private harness **failed its final read-count assertion** after saving the stop. It assumed every startup read reached the browser. A separate offline check reconciled the first record against the response and native ledgers. The host checked one document, three stylesheets and 35 script responses. One parser request had consumed its declaration and passed the script fingerprint check but had no handoff. The other pending request had no declaration and stayed behind the dynamic read barrier. This mixed set was ineligible for the dynamic-only shutdown timing comparison.

The observer checks for overlapping dynamic requests again when a large parse returns. That guard prevents a late startup handoff from repairing the earlier snapshot. The evidence is consistent with this guard firing. The public stop label alone does not identify a particular worker or measure when Chromium would have requested more files. There is no evidence about any further dynamic requests on this visit.

**Zero dynamic reads, zero dynamic deliveries and zero verified actions.** No retry, approval, model call, ZIP or replay occurred. Production permissions and replay requirements are unchanged.

## Offline verification

Two disconnected rehearsals used simulated DNS and HTTPS. At exactly 1,310,720 bytes the worker series took 603 ms. All 11 startup scripts were confirmed. Each of six dynamic requests had one exact match, including five with two candidates. Two native holds were confirmed at the stop. At 1,310,721 bytes the aggregate check refused the seventh input and no dynamic request was observed.

A [controlled overlap](../../../references/evaluation/load-observation.test.mjs) held worker completion until Chromium produced a dynamic hold. Five startup scripts passed response checks, four reached the browser and the one pending dynamic request remained unverified. The test reproduces the count difference without a public retry. Other controls cover incorrect positions, competing keys, reused IDs, delayed receipts and oversized inputs.

A seventh request originally caused the comparison to discard the group while reporting only six observations. The new control reproduced the undercount. The report now counts all observed requests and explicitly refuses groups over six without evaluating the excess. This change followed the public visit and did not affect its single observation.

All 116 focused checks passed with Node 24, Chromium and the existing Playwright installation. These are separate from the private rehearsals and the interrupted public visit.

```sh
A11YQUEST_VERIFY_INSTALL=1 node --test references/evaluation/{native-responses,pending-pair,pending-six,lean-inventory,bounded-inventory}.test.mjs references/evaluation/load-observation.test.mjs
```

A possible next comparison is to separate verification of already requested startup bytes from their browser handoff. Freeze the exact outstanding inputs at the first dynamic request and test the ordering in isolation. Keep later discoveries, missing receipts and conflicting registrations ineligible. No change to live behavior is authorized by these results.
