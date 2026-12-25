# Bounded startup parsing in isolation

[Milestone 6 plan](../unfamiliar-site-authoring.md#delivery-order) · [Issue #287](https://github.com/coryj627/a11yquest/issues/287) · [Earlier observation](shared-observation.md) · [Shared modules](shared-modules.md)

## Decision

**A separate worker can supply a complete inventory for larger synthetic registrations.** Exploration and independently extracted ZIPs completed at the tested limits. Keep all live limits unchanged. The earlier observation counted seven files over 64 KiB. It did not measure their exact sizes, contents or parsing costs. This result cannot establish coverage for them.

The experiment concerns the startup inventory only. The loader, caller, mapping frames and child registration still require sources of at most 64 KiB. All earlier modes retain their original checks. No real page, participant, model, production change or new execution permission was involved.

## Acceptance criteria and implementation

1. Use the existing parser and [registration checks](../../../references/evaluation/public-navigation.mjs) on the entire response. Reject an unsupported suffix, invalid syntax, duplicate ownership or excess work. Reading a prefix cannot rule out a conflicting registration later in the file.
2. In the [disposable guest](../../../references/evaluation/first-visit.mjs), only a checked, declared startup script above 64 KiB may enter the larger inventory. Keep the original document, request, preload, delivery and response checks. Replay must match its exact fingerprint before the worker runs. Retain the separate loader exception and verify every other startup registration.
3. The [worker](../../../references/evaluation/bounded-inventory.mjs) runs a fixed copy of the trusted parser. It receives the response as data and never runs page code. The [predictor](../../../references/evaluation/predict-mapping.mjs) uses its result only for that response buffer at handoff. A failure or cancellation cannot provide partial entries. No page input sets worker code, budgets or a grant.
4. Repeat the approved set and exact fingerprints in a fresh ZIP, including the larger files. Recheck the header click, destination and visible heading. No interrupted run may confirm an action.

The following are experimental budgets chosen for this comparison. The browser network and journey limits remain in force.

| Resource | Bound |
| --- | --- |
| Larger inputs | Up to eight, 256 KiB each and 1 MiB combined |
| Parser workers | One at a time, a fresh worker per larger file |
| Time | 1 second per worker and 3 seconds from the first large input for the series, subject to the enclosing visit deadline |
| V8 limits per worker | 64 MiB old generation, 8 MiB young generation, 4 MiB stack |
| Returned inventory per file | Up to 4,096 keys, 32 calls and 64 KiB of serialized entries |

Node worker limits apply to the V8 regions listed above. They do not cap total process memory. Timing includes worker startup and shutdown. The observations below describe these fixtures on the test computer.

## Evidence

The original control stopped even with a single 65,537-byte non-loader input. The seven-file baseline stopped before any child read. The first implementation completed exploration but the ZIP stopped because the generated runner referenced an optional evaluation check that had been omitted. Applying the same generation condition as the existing check fixed the mismatch. The first competing-key control replaced the active caller and prevented its invocation. Changing the duplicate to an inactive owner exercised the prediction check before the child read.

The final focused series passed 15 tests in 24.7 seconds, including offline installs and a deliberately stalled worker. Each browser visit used a fresh disconnected container. The seven-file fixture places the final key past the old limit in the larger scripts. The eight-file control includes 1,600 distinct functions in one file.

| Larger inputs | Exploration, worker time / browser time | Fresh ZIP, worker time / browser time |
| --- | --- | --- |
| Seven, 917,505 bytes including a 256 KiB file | 415 / 1,040 ms | 408 / 889 ms |
| Eight, exactly 1 MiB | 832 / 1,712 ms | 847 / 1,498 ms |

The first series confirmed all 14 responses for the seven-file case. The eight-file case confirmed 15. A one-byte substitution in a large file stopped replay before that handoff and before any child read. An unchanged extraction completed again. A conflicting owner beyond the old bound stopped prediction. Exceeding either byte budget by one, supplying nine files, exceeding the key limit, malformed syntax and an unsupported tail all prevented a child read. The stalled worker timed out without publishing a result. Oversized role controls rejected the caller before a child read and withheld an oversized child at registration.

## Reproduce

Use the [disconnected browser prerequisites](isolated-browser.md#reproduce), Node 24 and the offline package cache. The [synthetic cases](../../../references/evaluation/six-dependencies.test.mjs) use simulated DNS and HTTPS.

```sh
A11YQUEST_TEST_SECCOMP="$profile" A11YQUEST_VERIFY_INSTALL=1 \
  node --test --test-name-pattern='bounded inventory' references/evaluation/six-dependencies.test.mjs
```
