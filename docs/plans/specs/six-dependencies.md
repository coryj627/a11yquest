# Concurrent first-party scripts in an isolated guest

[Milestone 6 plan](../unfamiliar-site-authoring.md#delivery-order) · [Issue #279](https://github.com/coryj627/a11yquest/issues/279) · [Overlapping requests](pending-pair.md) · [Paired preload](paired-preload.md) · [First-visit fingerprints](first-visit.md)

## Decision

**Keep the live limit at one dynamic file.** In the synthetic application, groups of one through six files completed the header action and fresh ZIP replay. Each file needed its own evidence. The [separate public observation](../unfamiliar-site-sessions.md#overlapping-script-measurement) established only one mapping. The other five requests remain unclassified.

The [experiment](../../../references/evaluation/first-visit.mjs) runs in disposable copies with simulated DNS and HTTPS at a fixed test origin. The multi-file option is available only to the evaluation harness. Production, previously generated runners and the one-file live trial have no new permission. No public page, AI service or participant was involved.

## What qualifies a request

1. Keep the single verified preload with its exact original script tag. Use earlier parser-initiated files to establish the loader, table and caller. Preserve the 32-call ceiling. Require one to six unambiguous predictions with distinct addresses, lookup keys and module IDs. An unresolved call cannot authorize a read.
2. Freeze the prediction set and stack for each browser request. All selected calls must share the same startup evidence and precede the first dynamic handoff. A later request cannot join the group, even for a predicted file.
3. Before each host read, verify the [native response hold](native-responses.md), current document, same-origin address, absence from the original declaration and preload lists, and [exact call and mapping](observed-module.md). A prior hold cannot cover another address. Retain the existing address, response, time, size and execution checks.
4. Before each handoff, check the same request and document, the returned source and exactly the expected module registration. Every native response must be confirmed. A verified sibling may already have reached Chromium when another file fails. The failed file stays withheld and the journey stops.
5. Record only the selected files. In a fresh ZIP, require the approved set and recompute each fingerprint using the address, body, literal media type, disposition and selected mapping. A new address stops before a read. A changed file stops before its handoff. A missing file stops at confirmation. The ZIP checks the original document and destination independently.
6. Verify the unique header link, click, destination and visible heading on each visit. The synthetic link appears only after all requested modules contribute. Matching bytes alone cannot establish the outcome.

## Measurements

The [test server](../../../references/evaluation/six-dependencies.test.mjs) can queue synthetic replies until all requested files are in flight. It reverses their release order during exploration. Replay changes the viewport to request the same files in reverse order and releases replies in read order. The observer measures simultaneous requests by Chromium request ID. It does not delay or reorder browser events.

The initial one-file control saw six requests and refused the six candidates before a dynamic read. A first ZIP assertion read the plan one level too deep and stopped before replay. Correcting that assertion allowed the six sizes to run. Immediate responses then exposed a separate timing error. The first handoff preceded the second response hold even though Chromium had reported all six requests. Checking the browser request time fixed that case without adding a wait or accepting later requests. Three focused container repeats passed both the immediate and later-request controls.

Two final container series passed all 22 test cases each. Each series used 43 fresh browsers, including every refusal. The first took 62.4 seconds and the second 61.8 seconds with offline installs. For the six-file successes the reported browser time ranged from 444 to 847 ms across both series.

| Across the two final series | Completed | Stopped as expected |
| --- | ---: | ---: |
| Exploration | 18 | 24 |
| Fresh ZIP | 16 | 28 |

Every one-byte change was blocked before its file reached Chromium in all 12 attempts. Between one and five independently verified siblings had already reached handoff in those cases. No failed ZIP confirmed a step. The matching ZIP completed again after each group of refusals.

| Control | Observed result |
| --- | --- |
| Existing one-file rule with two or six candidates | The second request was refused. Six candidates stopped before any dynamic read. |
| One through six concurrent files | The peak matched the group size. Chromium confirmed every response, including all 12 for the six-file journey. |
| Seven candidates or repeated address, lookup key or module ID | No dynamic file was read. |
| Computed caller, unknown address or conflict with original markup | The affected read was refused. |
| Another file's module or an extra module in the response | The affected response was withheld. |
| A single added byte in each of the six positions, or a case change in either header | The changed response was withheld even with the expected module ID. |
| Missing or additional file, same file through a computed call, or later request | Replay stopped with zero confirmed actions. |
| Unexpected navigation or hidden heading with unchanged files | The journey checks stopped replay. A subsequent unchanged run completed. |

A fingerprint proves continuity with a reviewed first visit. It cannot prove publisher identity, benign effects or keyboard accessibility. This synthetic comparison uses one loader format and one startup group. It does not establish that all pending scripts on an unfamiliar site are necessary or can be verified.

## Reproduce

Use the [isolated browser prerequisites](isolated-browser.md#reproduce), Node 24 and a populated offline npm cache. With the profile set, each visit launches a new disconnected container. The ZIP is extracted separately for every replay, checked against its digest and inventory, installed offline and tried without permission before receiving its own one-use grant. Only the test fixture and launch configuration are supplied outside the ZIP.

```sh
A11YQUEST_TEST_SECCOMP="$profile" A11YQUEST_VERIFY_INSTALL=1 \
  node --test references/evaluation/six-dependencies.test.mjs
```

Without the profile, the same regression checks run against simulated transport in fresh offline browser contexts. This mode does not demonstrate container isolation.
