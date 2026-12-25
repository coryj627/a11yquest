# Caller positions and startup inventory at the first stop

[Milestone 6 plan](../unfamiliar-site-authoring.md#delivery-order) · [Issue #285](https://github.com/coryj627/a11yquest/issues/285) · [Observation](../unfamiliar-site-sessions.md#caller-positions-and-startup-inventory) · [Earlier counts](pending-six.md) · [Isolated requirements](shared-modules.md)

## Decision

**All five unresolved caller positions shared the source of their respective mapping frames. The startup inventory failed the isolated requirements.** A separate loader appeared in all six requests. Seven startup scripts besides the loader exceeded the 65,536-byte analysis limit. The local comparison also found two candidate entries for each unresolved address.

Keep the live three-source check, one-file limit and existing analysis bounds. The observation withheld every dynamic request. Caller positions alone cannot establish distinct module owners, decide which candidate ran or prove a file would be necessary. Neither the returned modules nor the intended interaction were measured.

## One fresh observation

The [observer](../../../references/evaluation/pending-pair.mjs) ran on a disposable copy of the one-file guest. The host supplied only the initial document and checked startup assets to a network-disconnected browser. The diagnostic prohibited all dynamic host reads, another document and setup confirmation. No wait was extended. The first interruption froze the original tag count, handoffs, receipts, earlier prediction set and evidence for each request. Post-visit analysis had no path back to the guest.

There were six distinct pending route addresses and six native script requests. Each came from an external script passing a parameter to `appendChild`. None had a matching original declaration or preload. All six shared the final startup snapshot. Ordinals describe this visit alone.

| Request | Native hold at cutoff | Caller position | Live mapping | Local candidate entries for address |
| ---: | --- | --- | --- | ---: |
| 1 | Verified | Separate from table and loader | Matched | 1 |
| 2 | Verified | Same file as table | Unresolved | 2 |
| 3 | Unconfirmed | Same file as table | Unresolved | 2 |
| 4 | Unconfirmed | Same file as table | Unresolved | 2 |
| 5 | Unconfirmed | Same file as table | Unresolved | 2 |
| 6 | Unconfirmed | Same file as table | Unresolved | 2 |

The first mapping anchored the loader identity. Its initial browser script ID and address matched the first frame in every other request. For each of requests 2 through 6 the [source check](../../../references/evaluation/module-mappings.mjs) found six leading frames, two mapping positions, a return to the first source and a caller position in the second source. These ten positions were part of a 27-frame stack. The check stopped at source count. The observation does not establish whether different requests used the same table. Only an independently verified hold can bind a route to a browser request.

## Inventory and candidate limits

- **Coverage.** The 35 eligible startup tags matched 35 handoffs and 35 confirmed script responses. This includes the checked preload. The [registration parser](../../../references/evaluation/public-navigation.mjs) recognized 27 files, including the preload. Eight were outside the inventory. The separately verified loader fits the size bound and is the only permitted exception. The other seven exceeded the bound. Their registration contents are unknown.
- **Call sites.** The ordinary predictor supplied two candidates across 16 calls. After shutdown the [isolated predictor](../../../references/evaluation/predict-mapping.mjs) considered shared modules using only those same startup bytes. It produced 12 entries across 16 calls, above the six-entry limit. No conflicting registration key was reported among recognized inputs. A unique key can still have multiple candidate calls for an address.
- **Ambiguity.** The first address had one local match and its positions agreed. Each of the other five had two matches, so the observer selected neither. The counts cannot distinguish repeated calls from other mappings to the same address. Resolving these choices would still require the complete inventory and independent browser evidence.

No addresses, identifiers, source, hashes or stacks appear in the report. No public dynamic script was requested from the host or delivered to the browser. No production code, approval, replay or safety limit changed.

## Reproduce offline

Two disconnected rehearsals used the restricted launcher with simulated transport. One placed five callers in the table file and the other put them in the loader. Both identified the correct arrangement with all dynamic files withheld. The [regression cases](../../../references/evaluation/pending-six.test.mjs) also cover incomplete snapshots, late receipts, an oversized preload and a complete inventory. A separate synthetic case with two calls per shared address reproduced 12 candidates and left each duplicated address unresolved.

With Node 24, Chromium and the project Playwright install, run the simulated checks locally.

```sh
A11YQUEST_VERIFY_INSTALL=1 node --test references/evaluation/{module-mappings,pending-origin,pending-pair,pending-six}.test.mjs
```
