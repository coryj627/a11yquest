# Startup worker failures and the 1.25 MiB comparison

[Milestone 6 plan](../unfamiliar-site-authoring.md#delivery-order) · [Issue #293](https://github.com/coryj627/a11yquest/issues/293) · [Earlier observation](position-observation.md) · [Original budgets](bounded-startup.md) · [Position verification](position-choice.md)

## Decision

**The 1.25 MiB budget covered the previous byte total and passed fresh ZIP replay at the exact ceiling in isolation.** It did not eliminate worker failures. The same valid, dense input completed in four of eight measured runs and reached the worker memory limit in the other four.

The earlier public observation retained a generic worker stop, counts and timing. It retained neither a typed error nor the script. Syntax and memory failures both reproduced that stop in synthetic tests. The cause of the earlier failure remains unknown.

Keep the larger budget confined to the [synthetic trial](../../../references/evaluation/first-visit.mjs). Earlier comparisons and post-shutdown analysis keep their 1 MiB default. All live limits, including one dynamic dependency, remain unchanged. No public visit, model transfer or production change occurred.

## Acceptance criteria and controls

1. Retain the first failing input’s place in the queue and a fixed diagnostic label. Never report worker messages, source, stacks or exit values. Do not publish a failed worker’s result or use an incomplete inventory for delivery.
2. Change only the combined allowance for larger startup registrations, from 1,048,576 to 1,310,720 bytes. Keep eight files maximum, 256 KiB per file, one worker at a time, one second per worker and three seconds per series. Retain the 64, 8 and 4 MiB V8 limits for old generation, young generation and stack. These limits do not cap total process memory.
3. Keep the 4,096-key, 32-call and 64 KiB serialized output bounds. Keep the 64 KiB source checks on the loader, callers, table frames and returned modules. The original browser and execution deadlines still apply.
4. Check exact caller and table positions, ownership, native receipts and response fingerprints. Require a fresh ZIP installation to reproduce the interaction, destination and visible heading. Withhold a changed startup file and refuse changed call positions before reading the affected child.

## What the diagnostic records

The [worker](../../../references/evaluation/bounded-inventory.mjs) uses the existing parser with response bytes supplied only as data. The previous broad stop category remains available. A fixed detail and the one-based input ordinal identify the first refusal, even if other files have already queued.

| Stop | What can be distinguished |
| --- | --- |
| Worker | Invalid encoding, syntax, range or other parser exception, Node’s explicit worker memory error, startup failure, unexpected exception, exit without a reply, invalid reply or cancellation |
| Time | Individual worker deadline or remaining series time |
| Registration | Unsupported registration or excess keys, calls or serialized output |
| File or total | Individual size, file count or aggregate bytes |

A range error alone does not establish memory exhaustion. The memory label requires Node’s `ERR_WORKER_OUT_OF_MEMORY`. The [diagnostic tests](../../../references/evaluation/bounded-inventory.test.mjs) check missing replies, cancellation, queued inputs, deadlines and disclosure. The [post-shutdown controls](../../../references/evaluation/pending-six.test.mjs) retain the original size limit and discard earlier results after a worker failure.

## Same bytes, different structure

The [worker trial](../../../references/evaluation/worker-budget.trial.mjs) uses seven synthetic inputs totaling 1,124,818 bytes. Each series keeps the same individual lengths. Only the sixth input’s contents change. The chosen sizes reproduce aggregate counts from the previous observation. They do not identify the public scripts or their order.

The original implementation reported a generic worker failure for both malformed syntax and the 4,000-function input. The simpler controls reached the original aggregate limit. With diagnostics and the isolated budget, four exploratory series and four repeats using the checked-in trial gave the following results on Node 24.19.0.

| Sixth input | Completed series | Observed refusal |
| --- | ---: | --- |
| Simple registration | 8 of 8 | None |
| Malformed syntax | 0 of 8 | Syntax on input six, every time |
| 1,600 functions | 8 of 8 | None |
| 3,200 functions | 8 of 8 | None |
| 4,000 functions | 4 of 8 | Worker memory limit on input six, four times |

A function count is not a portable threshold. Each run started fresh. Failed runs were retained and no failure triggered a retry. The test checks the reported cause and the absence of a failed result without requiring a particular memory outcome.

## Disconnected browser results

The [browser comparison](../../../references/evaluation/six-dependencies.test.mjs) used simulated DNS and HTTPS. The original 1 MiB control refused the seventh input before a child read. With the larger budget the same seven inputs, including the 1,600-function registration, completed with five caller pairs resolved across six requests. The ZIP reversed request order.

| Synthetic case | Exploration, worker / browser time | Fresh ZIP, worker / browser time | Confirmed responses each |
| --- | --- | --- | ---: |
| Seven files, 1,124,818 bytes | 457 / 1,104 ms | 443 / 938 ms | 19 of 19 |
| Eight files, exactly 1.25 MiB | 464 / 1,122 ms | 459 / 941 ms | 15 of 15 |

The focused series passed eight checks in 15.1 seconds. An extra byte over either size limit, a ninth file and conflicting ownership stopped before any child read. A changed startup response was withheld. Changing a call position with identical bytes stopped the affected child read. The original ZIP completed again after both refusals.

## Reproduce

Use Node 24 and the project’s Playwright installation. Run the worker trial separately to observe resource sensitivity. For the browser comparison use the [disconnected launcher prerequisites](isolated-browser.md#reproduce) and the offline package cache.

```sh
node --test references/evaluation/bounded-inventory.test.mjs
node --test references/evaluation/worker-budget.trial.mjs
A11YQUEST_TEST_SECCOMP="$profile" A11YQUEST_VERIFY_INSTALL=1 \
  node --test --test-name-pattern='isolated budget' references/evaluation/six-dependencies.test.mjs
```
