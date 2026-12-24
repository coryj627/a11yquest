# Checking the observed module call

[Milestone 6 plan](../unfamiliar-site-authoring.md#delivery-order) · [Issue #269](https://github.com/coryj627/a11yquest/issues/269) · [First-visit control](first-visit.md) · [Earlier public observation](pending-prediction.md)

## Decision

**The isolated guest could verify the call Chromium actually made even when 14 other calls were unresolved.** The same ZIP stopped a different call for the same file before reading it. A matching address and matching bytes alone would have missed the change.

Keep this option in the lab. The [earlier observation](pending-prediction.md) supplied only the counts for this comparison. The live page may have different code, timing or incomplete evidence. It supplied no independently trusted file contents. No public visit, model transfer or production change was involved.

## What the host checked

The [synthetic caller](../../../references/evaluation/module-fixture.mjs) has 16 calls. Two use literal keys with distinct addresses and module IDs. Fourteen use a computed expression. The [original rule](first-visit.md) still requires every call to resolve. It refused this caller before a child read.

The [alternative](../../../references/evaluation/first-visit.mjs) allows at most 32 recognized calls and one or two distinct, unambiguous candidates. This ceiling is a test limit. The host freezes the candidates from previously delivered startup scripts when Chromium requests the file. An unresolved call supplies no candidate and grants no read.

For the one eligible insertion, the host checks the native request identity, document, stack positions, caller, literal key, dependency table and selected address before reading the child. It then verifies the file's module registration before delivery. The response fingerprint includes the selected mapping. The same checks run again in a fresh ZIP alongside exact document, stylesheet and script fingerprints. Changing the viewport exercises different branches without changing files. The address digest and unresolved count are diagnostics only.

The [tests](../../../references/evaluation/first-visit.test.mjs) use simulated DNS and HTTPS. A preview makes no lookup. The visit spends a single authorization. The guest must independently locate the header link and verify the click, destination and heading. Each fresh extraction checks the archive and installs from the offline cache.

## Results

The first seven checks passed in 10.1 seconds. Four further series passed all seven checks each in 10.3 to 12.3 seconds per series.

| Across the four further series | Observation |
| --- | --- |
| First visit with a literal call | 4 completed |
| First visit with computed call, substituted file, shared address or 33 calls | 16 stopped before reading the child |
| First visit with the wrong registered module | 4 stopped after the read and before delivery |
| Matching ZIP before and after interruptions | 8 completed |
| Same address through a computed call | 4 stopped before reading the child |
| Other valid branch | 4 stopped before reading the alternate file |
| Changed caller or one extra newline in the child | 8 stopped before delivering the changed file |

The [container trial](../../../references/evaluation/isolated-browser.trial.mjs) used six separate Chromium containers without a network route, host mounts or persistent profiles. The host supplied the synthetic responses. The first visit and both matching replays completed. The computed and alternate calls stopped before a child read. The changed child stopped before delivery. All three interruptions left the action unconfirmed. The harness provisions the containers separately from the archive.

These checks establish continuity with the reviewed visit. The [first-visit comparison](first-visit.md#controlled-results) showed how two different initial files can both satisfy the same mapping and visible outcome. A valid registration cannot authenticate unfamiliar code or rule out an extra effect.

## Reproduce

Use Node 24, Playwright with Chromium and a populated offline npm cache. Follow the [pinned image and profile setup](isolated-browser.md#reproduce) for the container trial.

```sh
A11YQUEST_VERIFY_INSTALL=1 node --test --test-name-pattern='observed call|unresolved alternatives' references/evaluation/first-visit.test.mjs
A11YQUEST_TEST_SECCOMP="$profile" A11YQUEST_VERIFY_INSTALL=1 \
  node --test --test-name-pattern='the observed call' references/evaluation/isolated-browser.trial.mjs
```

Run the whole `first-visit.test.mjs` file to include the original rule and its refusal controls.
