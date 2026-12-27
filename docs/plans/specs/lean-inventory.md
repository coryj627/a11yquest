# Lower-memory startup parsing in isolation

[Milestone 6 plan](../unfamiliar-site-authoring.md#delivery-order) · [Issue #297](https://github.com/coryj627/a11yquest/issues/297) · [Previous observation](budget-observation.md) · [Worker budgets](worker-budget.md) · [Exact positions](position-choice.md)

## Decision

Keep selective scope analysis as an isolated experiment. It completed all 40 measured parses under the existing limits. The original worker completed 25. A file in which every function needed binding analysis showed little difference. These synthetic results warrant a separate read-only observation after browser shutdown. They cannot establish that the file that exhausted memory in #295 will fit.

## What changes

Both workers use the Babel parser bundled with Playwright. Each decodes and parses the whole file, validates the registration and records every module key and owner. The experimental worker then walks each registered function with Babel’s `traverseFast`, including parameter defaults and nested code. It uses the same call test as the binding checks for `.A` and `.l`.

If a sibling function contains no possible matching call, the worker leaves its slot empty during scope analysis. This change affects only the worker’s private syntax tree. It keeps the wrapper, every potentially relevant function in full, the owner map, original source positions and the fingerprint of the full response. This saves work building scope information. The initial syntax tree still has to fit. Calls with unresolved inputs or owners remain unresolved. Parsing failures stop the inventory without a partial result, retry or fallback.

The [worker](../../../references/evaluation/bounded-inventory.mjs) still handles one input at a time. The experiment allows up to eight larger inputs, each at most 256 KiB, with a combined ceiling of 1.25 MiB. The 1 MiB control remains available. Each input gets at most one second within three seconds for the series. V8 limits remain 64 MiB old generation, 8 MiB young generation and 4 MiB stack. Each result is limited to 4,096 keys, 32 requests and 64 KiB serialized. Larger files cannot supply browser frames. The 64 KiB bounds on loader, caller, table and child evidence remain in force.

In #297 only the isolated experiment selected this worker. No public visit, live delivery change, author data or model call was involved. The [subsequent observation](lean-observation.md) used it after browser shutdown. The live limit remains one dynamic dependency.

## Worker comparison

The [comparison](../../../references/evaluation/lean-inventory.trial.mjs) alternated which worker went first across eight pairs for each synthetic 228,714-byte input. Each attempt used a fresh worker. The host sampled V8 used heap about every 5 ms after the worker came online. Heap figures are medians of the largest sample per attempt. They can miss short peaks and exclude other process memory. Median times include worker startup and termination. Both measures include failed attempts.

| Registered functions | Original completed | Selective completed | Median largest heap sample (MiB), original → selective | Median time (ms), original → selective |
| --- | ---: | ---: | ---: | ---: |
| 1,600 unrelated | 8/8 | 8/8 | 39.4 → 23.6 | 104 → 76.5 |
| 3,200 unrelated | 8/8 | 8/8 | 58.5 → 29.8 | 156.5 → 85 |
| 4,000 unrelated | 1/8 | 8/8 | 62.4 → 34.0 | 200 → 89 |
| 4,000 plus a late caller and table | 0/8 | 8/8 | 61.5 → 33.8 | 201.5 → 88.5 |
| 1,600 with possible calls in every function | 8/8 | 8/8 | 47.3 → 47.9 | 184.5 → 181 |

All 15 original refusals reported the worker memory limit. Successful pairs produced identical inventories. For the late caller case only the selective worker finished, so [independent assertions](../../../references/evaluation/lean-inventory.test.mjs) checked every key, owner, literal, file, module ID and call offset. Tests also covered Unicode, escaped names, wrapper bindings, nested calls, shadowing, reassignment, ambiguous ownership, malformed tails and excess inputs.

An initial sampling prototype started too early to collect usable measurements. After correcting the sampling start, the preliminary series completed 26/40 original and 40/40 selective. The table shows the separate final series after making the relevance flag explicit. The differences between runs make function counts unreliable as admission thresholds.

## Disconnected browser and ZIP

The [browser cases](../../../references/evaluation/six-dependencies.test.mjs) used simulated DNS and HTTPS and seven larger inputs totaling 1,124,818 bytes. The sixth contained 4,000 unrelated functions followed by a computed call and table. Five calls remained unresolved. For six synthetic requests, exact browser positions resolved five pairs among 12 candidates. The separate loader and every response still required independent verification.

Exploration, reversed-order ZIP replay and another unchanged ZIP replay after the refusals each confirmed 19 of 19 responses, the requested header click, destination and visible heading. Each replay started in a fresh guest.

- A one-byte change in an unrelated function stopped delivery before any child read.
- A different call position with identical bytes stopped the affected child read.
- The wrong destination was withheld. A hidden arrival heading failed the outcome check.
- A conflicting owner and a thirteenth candidate beyond 64 KiB each stopped prediction before any child read.

## Reproduce

The comparison used Node 24.19.0 and Playwright 1.66.0. Run the worker measurement on its own. Use the [disconnected launcher prerequisites](isolated-browser.md#reproduce) and offline package cache for the browser cases.

```sh
node --test references/evaluation/lean-inventory.test.mjs
node --test references/evaluation/lean-inventory.trial.mjs
A11YQUEST_TEST_SECCOMP="$profile" A11YQUEST_VERIFY_INSTALL=1 \
  node --test --test-name-pattern='selective scopes' references/evaluation/six-dependencies.test.mjs
```
