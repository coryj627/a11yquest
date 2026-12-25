# Choosing between duplicate mappings by browser position

[Milestone 6 plan](../unfamiliar-site-authoring.md#delivery-order) · [Issue #289](https://github.com/coryj627/a11yquest/issues/289) · [Bounded startup](bounded-startup.md) · [Earlier observation](shared-observation.md)

## Decision

**Exact browser positions distinguished five pairs of calls in the isolated application.** Fresh ZIP replay accepted a different request order. Switching to another valid call with identical script bytes stopped the affected request before the host read it.

Keep the live one-file limit, separate sources and original parsing bounds. This experiment used synthetic registrations. The earlier observation established the number of candidates for each address. Their precise arrangement, the eligibility of the larger scripts and the availability of all native confirmations on a public page remain unknown.

## Acceptance criteria

1. Start with the [complete inventory](bounded-startup.md). Freeze the predictions before the request. Keep the loader separate. Only the disposable [position experiment](../../../references/evaluation/first-visit.mjs) allows up to 12 entries for seven possible addresses across at most 32 calls. Keep the isolated limit of six actual requests in one wave.
2. Allow at most two candidates per address. A pair needs two different literal calls, the same verified source for both callers and their table, and the same child module ID. The two calls can use one row or two distinct rows with separate keys. No other address can claim those keys or the same child ID.
3. Bind each request to its own browser evidence. Check **every** candidate for its address with the [existing source and position verifier](../../../references/evaluation/module-mappings.mjs). Require exactly one matching caller and table row before any host read for that address. A computed call cannot borrow a literal call’s prediction.
4. Save a digest of the selected candidate, including both positions, under a separate key for that address. On fresh replay repeat the selection and compare the digest before reading that child. Retain response fingerprints, registration checks, browser receipts, the requested header click, destination and visible heading checks.

## Results

The earlier inventory mode stopped on 12 entries before reading a child. The new fixture reproduced the distribution of 16 calls, 12 literal predictions, one single and five paired requested addresses, and one unused address. The five pairs placed two calls on the same line and varied which one ran. Four computed calls remained inactive. Seven larger startup files totaled 917,505 bytes.

The focused run passed 11 tests in 32.4 seconds. Each of the 22 browser visits used a fresh network-disconnected container. The host simulated DNS and HTTPS.

| Visit | Pairs resolved | Confirmed responses | Worker time | Browser time |
| --- | ---: | ---: | ---: | ---: |
| Exploration with responses in reverse order | 5 | 19 of 19 | 409 ms | 1,041 ms |
| Fresh ZIP with requests in reverse order | 5 | 19 of 19 | 400 ms | 910 ms |
| Fresh ZIP after interruptions | 5 | 19 of 19 | 404 ms | 927 ms |

- A separate two-row case selected the later row during exploration and replay. Pairing its caller with the wrong row failed. Taking the other valid branch failed the saved position check. Neither refusal read the child. The original branch completed again.
- Three calls for one address, conflicting child IDs, separate source files for a pair, a child ID reused across addresses, eight addresses and 13 predictions all stopped before any child read.
- A seventh request stopped the visit. Six reads had already started and no child reached the browser. A later wave stopped after the first handoff. A refusal applies to the affected request and cannot undo earlier reads or handoffs.
- Executing a computed call stopped that request before a read. A changed child was withheld. An unexpected destination was blocked. Hiding the heading at the correct destination failed the outcome check.

## Reproduce

Use Node 24, the [disconnected browser prerequisites](isolated-browser.md#reproduce) and the offline package cache. The [test cases](../../../references/evaluation/six-dependencies.test.mjs) extract and install the ZIP afresh for each replay.

```sh
A11YQUEST_TEST_SECCOMP="$profile" A11YQUEST_VERIFY_INSTALL=1 \
  node --test --test-name-pattern='duplicate positions' references/evaluation/six-dependencies.test.mjs
```
