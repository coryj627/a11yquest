# Classifying individual pending scripts

[Milestone 6 plan](../unfamiliar-site-authoring.md#delivery-order) · [Issue #281](https://github.com/coryj627/a11yquest/issues/281) · [Separate observations](../unfamiliar-site-sessions.md#individual-pending-requests) · [Prior counts](pending-pair.md) · [Isolated group](six-dependencies.md)

## Decision

**Keep the live one-file limit. Withhold all six dynamic files.** One request matched a previously predicted mapping. Five failed an independent source check and had no predicted address. Increasing the number of files or waiting for more response markers cannot supply that missing evidence. Whether any of the files are necessary for the requested interaction remains unknown.

## What Chromium observed

The first comparison identified the prediction, hold and stack stage for each request. It recorded no failed subcheck. A separate guest recorded the rule as well. The table describes that second observation in native request order. Numbers do not identify files across visits.

| Request | Native hold verified at stop | Earlier candidate | Independent check before any read |
| ---: | --- | --- | --- |
| 1 | Yes | Exact | Loader, table and caller agreed with the prediction |
| 2 | Yes | Absent | Two script sources in the checked prefix, three required |
| 3 | Unconfirmed | Absent | Two script sources in the checked prefix, three required |
| 4 | Unconfirmed | Absent | Two script sources in the checked prefix, three required |
| 5 | Unconfirmed | Absent | Two script sources in the checked prefix, three required |
| 6 | Unconfirmed | Absent | Two script sources in the checked prefix, three required |

All six came from external code passing a parameter to `appendChild`. None had an original script declaration or preload. All six used the same earlier snapshot with two candidate mappings and 14 unresolved calls. Each native address appeared once in the pending route ledger. Only a [verified response marker](../../../references/evaluation/native-responses.mjs) binds a route to its exact native request and frame. A hold records that local binding. The host never requested any of these six files, so their bytes and module registrations remain unknown.

For requests 2 through 6, all 27 frames fit within the 32-frame bound. The [mapping check](../../../references/evaluation/module-mappings.mjs) matched the first six positions to one source, the next two to a second, then a return to the first. Position ten, where the caller is expected, reused one of those two sources. This count applies only to those ten positions. The verifier stopped before checking the source digests and the code at those positions. The count alone cannot establish the roles of the functions or explain why the [predictor](../../../references/evaluation/predict-mapping.mjs) omitted an address.

## Safeguards and limits

- The [observer](../../../references/evaluation/pending-pair.mjs) takes the pending inventory at the first interruption. It uses the stack and predictions available at each request, records holds as of the cutoff and defers parsing until after the visit. Missing document evidence or more than six pending native requests yields counts only. Later notifications cannot change the result.
- Each disconnected guest retained the paired preload checks and the one-file limit. The diagnostic additionally withholds a mapped route and separately denies dynamic host lookups, further navigation and setup confirmation. No deadline, production guest, approved script or ZIP changed.
- Neither observation attempted a click or produced a replay. The earlier [isolated replay](six-dependencies.md) used synthetic files with independent evidence. It does not qualify these requests.
- The report contains only counts, ordinals, flags and classifications. It omits addresses, identifiers, source text, hashes and stack frames. Neither public record contains the later label distinguishing which source the caller position reused.

## Offline controls

The [synthetic checks](../../../references/evaluation/pending-six.test.mjs) exercise exact and computed calls, literal lists, unrelated matching strings, missing markers, ambiguous predictions, mixed snapshots and incomplete evidence. An address can match without a hold, and a predicted address can still fail the caller check. A list at a call site supplies no registration evidence. Every browser fixture checks that only the initial page and startup scripts reached the simulated host.

Two six-request fixtures reproduced one predicted match and five source count refusals. One placed the five calls in a different module in the table file. The other used a helper in the loader file. A screened label added after the observations distinguishes these fixtures by the shared frame position. Both remain blocked. Neither result identifies the public arrangement.

With Node 24, Chromium and the project Playwright install, run the simulated comparisons locally.

```sh
A11YQUEST_VERIFY_INSTALL=1 node --test references/evaluation/{module-mappings,pending-origin,pending-pair,pending-six}.test.mjs
```
