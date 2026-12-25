# Startup parsing and call positions after browser shutdown

[Milestone 6 plan](../unfamiliar-site-authoring.md#delivery-order) · [Issue #291](https://github.com/coryj627/a11yquest/issues/291) · [Observation](../unfamiliar-site-sessions.md#post-shutdown-position-checks) · [Previous cutoff](shared-observation.md) · [Parsing limits](bounded-startup.md) · [Position rules](position-choice.md)

## Decision

**Each of the six requests matched one exact call in the smaller sources. The startup inventory remains incomplete.** The bounded parser stopped on a worker error. Independently, the total size of the seven larger files exceeded the aggregate limit. Only two requests had verified browser holds at the cutoff.

Keep the live one-file limit, separate sources, parsing limits and existing stop. No dynamic file was read or delivered. These observations cannot authorize execution or establish that any returned script, action, arrival or replay would pass.

## What counted as evidence

1. Preserve the author’s instructions locally. Use one fresh disconnected browser and restrict the host to the initial document and eligible startup assets. Withhold every dynamic script before host lookup. Block another navigation, interactions and approval. Retain the first interruption without extending the wait.
2. Freeze each native request, its earlier prediction set, source evidence, original tags, handoffs and receipts at the stop. Only a confirmed hold binds a pending route to a specific browser request. A stack alone can support a position comparison.
3. After shutdown, check that [the observer](../../../references/evaluation/pending-pair.mjs) sees a disconnected browser. Require the common startup snapshot and confirmed script deliveries. Run the same [bounded parser](../../../references/evaluation/bounded-inventory.mjs) on the larger inputs in order. Discard all partial results on failure.
4. Compare every candidate for each requested address within the two-candidate bound. Use the [same group rules](../../../references/evaluation/first-visit.mjs) and [exact position checks](../../../references/evaluation/module-mappings.mjs) as the isolated trial. Report which inputs supplied the comparison. No result returns to the browser.

## One public observation

The first interruption came during initial setup after 1,502 ms of browser work. The host supplied one document, three stylesheets and 35 declared scripts, including the checked preload. All 39 receipts were confirmed. The six pending script requests had distinct addresses and the same final startup snapshot.

### Inventory

The ordinary inventory recognized 27 registrations. The separate verified loader is the sole allowed exception. Seven more scripts exceeded 64 KiB. All seven fit individually under 256 KiB.

- **Actual stop.** Five larger inputs parsed. The sixth worker failed after the series had used 783 ms of worker time. The recorded category was `worker`. It does not distinguish a parser exception from a resource failure or another worker error. The seventh file was never parsed.
- **Independent size constraint.** The seven files totaled 1,124,818 bytes, or 76,242 above the 1 MiB limit. Even a successful sixth parse would have left the seventh outside that budget.
- **Basis for comparison.** The observer discarded the five worker results. The smaller registrations yielded 16 calls and 12 literal candidates for seven possible addresses. The candidates met the group rules within that subset. Other registrations could introduce conflicting owners or additional calls.

### Exact positions

Ordinals identify requests in this visit alone. All six originated in external scripts using a parameter to `appendChild`. None matched an original declaration or preload. Only the first matched the live prediction.

| Request | Native hold at cutoff | Candidates | First candidate | Second candidate |
| ---: | --- | ---: | --- | --- |
| 1 | Verified | 1 | Matched | — |
| 2 | Verified | 2 | Caller mismatch | Matched |
| 3 | Unconfirmed | 2 | Caller mismatch | Matched |
| 4 | Unconfirmed | 2 | Caller mismatch | Matched |
| 5 | Unconfirmed | 2 | Caller mismatch | Matched |
| 6 | Unconfirmed | 2 | Caller mismatch | Matched |

Each pair contained two distinct calls from the same requesting module to the same mapping key and child ID. The caller and table shared a file and the loader was separate. The second call matched the observed position in every pair. Order is incidental. Always test both positions independently.

## Offline controls

Two disconnected rehearsals with simulated transport withheld every dynamic file. Seven larger inputs parsed in the first. A one-byte excess on the last file in the second discarded the earlier results. Both still found one matching position per request in the smaller set.

The first synthetic comparison detected a reused child ID at an unused address. That case remains a negative control, with distinct IDs in the positive fixture. A malformed script on the simulated page stopped the guest before a pending request appeared. Injecting malformed bytes into a synthetic frozen snapshot instead verified that a sixth worker failure discards five earlier results. This does not diagnose the public worker error. A separate browser fixture with seven valid inputs of the same combined size stopped on the aggregate budget after six parses.

The [tests](../../../references/evaluation/pending-six.test.mjs) also cover a connected browser, a computed call, a conflicting owner past the original limit and missing holds. Reproduce locally with Node 24, Chromium and the project Playwright installation.

```sh
A11YQUEST_VERIFY_INSTALL=1 node --test references/evaluation/{module-mappings,pending-origin,pending-pair,pending-six}.test.mjs
```
